import secrets
import uuid
from datetime import time
from typing import Literal
from zoneinfo import available_timezones

from fastapi import APIRouter, Header, Query
from pydantic import Field, field_validator
from sqlalchemy import delete, func, select, update

from ..core.config import get_settings
from ..core.security import digest, now, verify_password
from ..models import (
    AgentAction,
    AgentMessage,
    AgentSession,
    AuthSession,
    ConsentRecord,
    Device,
    DevicePermission,
    EmergencyContact,
    EmergencyEvent,
    FamilyGroup,
    Notification,
    Reminder,
    ReminderLog,
    SafetyEvent,
    User,
    VisionSession,
)
from ..services import safety
from ..services.common import SHARE_SCOPES, SYSTEM_SCOPES, audit, relatives, set_consent
from .deps import DB, In, Me, fail, limiter, own

router = APIRouter(tags=["Pengguna"])


class ProfileIn(In):
    full_name: str | None = Field(None, min_length=2, max_length=100)
    phone: str | None = Field(None, pattern=r"^(\+?\d{8,15})?$")
    region: str | None = Field(None, max_length=100)
    timezone: str | None = None

    @field_validator("timezone")
    @classmethod
    def tz(cls, v):
        if v and v not in available_timezones():
            raise ValueError("Zona waktu tidak dikenal")
        return v


class PrefsIn(In):
    font_scale: float | None = Field(None, ge=1, le=2)
    high_contrast: bool | None = None
    reduced_motion: bool | None = None
    simple_mode: bool | None = None
    speech_rate: float | None = Field(None, ge=0.5, le=1.6)
    speech_volume: float | None = Field(None, ge=0, le=1)
    speak_answers: bool | None = None
    sos_method: Literal["hold", "double", "single"] | None = None
    sos_countdown: int | None = Field(None, ge=3, le=30)
    emergency_number: str | None = Field(None, pattern=r"^\+?\d{3,15}$")
    save_conversations: bool | None = None
    inactivity_enabled: bool | None = None
    inactivity_hours: int | None = Field(None, ge=2, le=24)
    active_from: time | None = None
    active_until: time | None = None


class ConsentIn(In):
    scope: str
    granted: bool
    grantee_id: uuid.UUID | None = None


class DeviceIn(In):
    name: str = Field(min_length=1, max_length=80)
    kind: Literal["phone", "sensor"]
    platform: str | None = Field(None, max_length=20)
    push_token: str | None = Field(None, max_length=200, pattern=r"^Expo(nent)?PushToken\[.+\]$")


class PermissionIn(In):
    permission: Literal["signals", "notifications", "exact_alarm"]
    granted: bool


class SignalIn(In):
    signal: Literal["heartbeat", "motion", "impact"]
    battery: int | None = Field(None, ge=0, le=100)


class DeleteIn(In):
    confirm: Literal["HAPUS"]
    password: str | None = Field(None, max_length=128)


def prefs_out(u: User) -> dict:
    return {k: getattr(u.prefs, k) for k in PrefsIn.model_fields}


def me_out(u: User) -> dict:
    return {"id": u.id, "email": u.email, "role": u.role, "full_name": u.name, "phone": u.profile.phone, "region": u.profile.region, "timezone": u.profile.timezone,
            "email_verified": bool(u.email_verified_at), "mfa_enabled": u.mfa_enabled, "has_password": bool(u.password_hash), "preferences": prefs_out(u)}


@router.get("/users/me")
def me(me: Me):
    return me_out(me)


@router.patch("/users/me")
def patch_me(body: ProfileIn, me: Me, db: DB):
    for k, v in body.model_dump(exclude_unset=True).items():
        if v is None and k in ("full_name", "timezone"):
            continue
        setattr(me.profile, k, v or None)
    db.commit()
    return me_out(me)


@router.get("/users/preferences")
def get_prefs(me: Me):
    return prefs_out(me)


@router.patch("/users/preferences")
def patch_prefs(body: PrefsIn, me: Me, db: DB):
    for k, v in body.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(me.prefs, k, v)
    db.commit()
    return prefs_out(me)


@router.get("/users/me/export")
def export(me: Me, db: DB):
    """Salinan data milik pengguna dalam bentuk JSON."""
    def rows(model, *fields, where=None):
        q = select(model).where(where if where is not None else model.user_id == me.id)
        return [{f: getattr(r, f) for f in fields} for r in db.scalars(q)]
    audit(db, "user.exported", me.id)
    db.commit()
    return {"profile": me_out(me), "exported_at": now(),
            "reminders": rows(Reminder, "title", "kind", "instructions", "start_date", "at_time", "recurrence", "weekdays", "status"),
            "reminder_logs": rows(ReminderLog, "reminder_id", "due_at", "status", "acted_at"),
            "emergency_contacts": rows(EmergencyContact, "name", "relation", "phone", "email"),
            "emergency_events": rows(EmergencyEvent, "created_at", "is_drill", "status", "location", "closed_at"),
            "safety_events": rows(SafetyEvent, "created_at", "signal", "status", "resolution"),
            "consents": rows(ConsentRecord, "scope", "grantee_id", "text_version", "created_at", "revoked_at"),
            "conversations": [{"role": m.role, "content": m.content, "created_at": m.created_at} for m in
                              db.scalars(select(AgentMessage).join(AgentSession).where(AgentSession.user_id == me.id).order_by(AgentMessage.created_at))],
            "vision": rows(VisionSession, "mode", "result", "created_at"),
            "agent_actions": rows(AgentAction, "agent", "tool", "summary", "status", "created_at")}


@router.post("/users/me/delete", status_code=204)
def delete_me(body: DeleteIn, me: Me, db: DB):
    limiter.check(("password-check", me.id), 5, 300)
    if me.password_hash and not verify_password(me.password_hash, body.password or ""):
        fail(400, "Kata sandi tidak cocok.", "bad_credentials")
    # Grup milik anggota keluarga dialihkan ke pengguna utamanya, agar data mereka tidak ikut terhapus.
    for g in db.scalars(select(FamilyGroup).where(FamilyGroup.owner_id == me.id, FamilyGroup.primary_id.is_not(None), FamilyGroup.primary_id != me.id)):
        g.owner_id = g.primary_id
    audit(db, "user.deleted", None, me.id)
    db.flush()
    db.execute(delete(User).where(User.id == me.id))
    db.commit()


@router.get("/consents")
def consents(me: Me, db: DB):
    active = db.scalars(select(ConsentRecord).where(ConsentRecord.user_id == me.id, ConsentRecord.revoked_at.is_(None))).all()
    system = {c.scope: c.created_at for c in active if not c.grantee_id}
    shared = {(c.grantee_id, c.scope) for c in active if c.grantee_id}
    return {"system": [{"scope": k, "label": v, "granted": k in system, "since": system.get(k)} for k, v in SYSTEM_SCOPES.items()],
            "people": [{"id": u.id, "name": u.name, "role": r, "scopes": [{"scope": k, "label": v, "granted": (u.id, k) in shared} for k, v in SHARE_SCOPES.items()]} for u, r in relatives(db, me.id)]}


@router.put("/consents")
def put_consent(body: ConsentIn, me: Me, db: DB):
    if body.scope not in (SHARE_SCOPES if body.grantee_id else SYSTEM_SCOPES):
        fail(422, "Jenis izin tidak dikenal.")
    if body.grantee_id and body.granted and body.grantee_id not in {u.id for u, _ in relatives(db, me.id)}:
        fail(404, "Orang ini bukan anggota keluarga Anda.", "not_found")
    set_consent(db, me.id, body.scope, body.granted, body.grantee_id)
    db.commit()
    return consents(me, db)


@router.get("/devices")
def devices(me: Me, db: DB):
    rows = db.scalars(select(Device).where(Device.user_id == me.id, Device.revoked_at.is_(None)).order_by(Device.created_at)).all()
    perms = db.scalars(select(DevicePermission).where(DevicePermission.device_id.in_([d.id for d in rows]))).all()
    return [device_out(d) | {"permissions": {p.permission: p.granted for p in perms if p.device_id == d.id}} for d in rows]


def device_out(d: Device) -> dict:
    monitored = d.last_seen_at and (now() - d.last_seen_at).total_seconds() < 1800
    return {"id": d.id, "name": d.name, "kind": d.kind, "platform": d.platform, "battery": d.battery, "last_seen_at": d.last_seen_at, "status": "terpantau" if monitored else "tidak terpantau"}


@router.post("/devices", status_code=201)
def add_device(body: DeviceIn, me: Me, db: DB, x_device: str | None = Header(None)):
    known = safety.parse_id(x_device) if x_device else None
    d = db.get(Device, known) if known else None
    if d and (d.user_id != me.id or d.revoked_at):
        d = None
    if body.push_token:  # satu token hanya untuk satu akun
        db.execute(update(Device).where(Device.push_token == body.push_token).values(push_token=None))
    if not d:
        d = Device(user_id=me.id, kind=body.kind, name=body.name)
        db.add(d)
    d.name, d.platform, d.push_token, d.last_seen_at = body.name, body.platform, body.push_token, now()
    out = {}
    if body.kind == "sensor" and not d.key_hash:
        key = secrets.token_urlsafe(24)
        d.key_hash = digest(key)
        out["device_key"] = key  # hanya ditampilkan sekali
    db.flush()
    if body.kind == "sensor" and not db.scalar(select(DevicePermission.id).where(DevicePermission.device_id == d.id)):
        db.add(DevicePermission(device_id=d.id, permission="signals", granted=True))
    audit(db, "device.registered", me.id, kind=d.kind)
    db.commit()
    return device_out(d) | out


@router.put("/devices/{device_id}/permissions")
def device_permission(device_id: uuid.UUID, body: PermissionIn, me: Me, db: DB):
    d = own(db, Device, device_id, me)
    p = db.scalar(select(DevicePermission).where(DevicePermission.device_id == d.id, DevicePermission.permission == body.permission))
    if p:
        p.granted = body.granted
    else:
        db.add(DevicePermission(device_id=d.id, permission=body.permission, granted=body.granted))
    db.commit()
    return {"permission": body.permission, "granted": body.granted}


@router.delete("/devices/{device_id}", status_code=204)
def remove_device(device_id: uuid.UUID, me: Me, db: DB):
    d = own(db, Device, device_id, me)
    d.revoked_at, d.push_token, d.key_hash = now(), None, None
    audit(db, "device.revoked", me.id, device=str(d.id))
    db.commit()


@router.post("/devices/{device_id}/signals", tags=["Keselamatan"])
def signal(device_id: uuid.UUID, body: SignalIn, db: DB, x_device_key: str = Header()):
    """Dipakai sensor. Autentikasinya memakai kunci perangkat, bukan akun pengguna."""
    limiter.check(("signal", device_id), 60, 60)
    d = db.get(Device, device_id)
    if not d or d.revoked_at or not d.key_hash or not secrets.compare_digest(d.key_hash, digest(x_device_key)):
        fail(401, "Perangkat tidak dikenal.", "unauthenticated")
    allowed = db.scalar(select(DevicePermission.granted).where(DevicePermission.device_id == d.id, DevicePermission.permission == "signals"))
    if not allowed:
        fail(403, "Pengguna mematikan sinyal dari perangkat ini.", "forbidden")
    d.last_seen_at, d.offline_notified_at = now(), None
    if body.battery is not None:
        d.battery = body.battery
    u, event = db.get(User, d.user_id), None
    if body.signal == "motion":
        u.last_active_at = now()
    elif body.signal == "impact" and get_settings().safety_monitoring:
        event = safety.open_event(db, u, "impact", d.id)
    db.commit()
    return {"accepted": True, "safety_event": event.id if event else None}


@router.get("/notifications", tags=["Notifikasi"])
def notifications(me: Me, db: DB, limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0)):
    q = select(Notification).where(Notification.user_id == me.id)
    rows = db.scalars(q.order_by(Notification.created_at.desc()).limit(limit).offset(offset))
    return {"items": [{"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "data": n.data, "created_at": n.created_at, "read_at": n.read_at, "received_at": n.received_at} for n in rows],
            "total": db.scalar(select(func.count()).select_from(q.subquery())),
            "unread": db.scalar(select(func.count(Notification.id)).where(Notification.user_id == me.id, Notification.read_at.is_(None)))}


@router.post("/notifications/{notification_id}/received", tags=["Notifikasi"])
def received(notification_id: uuid.UUID, me: Me, db: DB):
    """Dipanggil aplikasi penerima saat notifikasi benar-benar muncul. Inilah bukti 'terkirim' untuk SOS."""
    from ..models import EmergencyDelivery
    from ..services.emergency import mark_delivered
    n = own(db, Notification, notification_id, me)
    if not n.received_at:
        n.received_at = now()
        if n.delivery_id:
            mark_delivered(db, db.get(EmergencyDelivery, n.delivery_id))
        db.commit()
    return {"received_at": n.received_at}


@router.post("/notifications/read", status_code=204, tags=["Notifikasi"])
def read_all(me: Me, db: DB):
    db.execute(update(Notification).where(Notification.user_id == me.id, Notification.read_at.is_(None)).values(read_at=now()))
    db.commit()


@router.post("/auth/logout-all", status_code=204, tags=["Autentikasi"])
def logout_all(me: Me, db: DB):
    db.execute(update(AuthSession).where(AuthSession.user_id == me.id, AuthSession.revoked_at.is_(None)).values(revoked_at=now()))
    audit(db, "auth.logout_all", me.id)
    db.commit()

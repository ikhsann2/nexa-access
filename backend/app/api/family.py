import uuid
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import delete, select, update

from ..core.security import now
from ..models import CaregiverAssignment, ConsentRecord, Device, EmergencyContact, EmergencyEvent, FamilyGroup, FamilyMember, OneTimeToken, SafetyEvent, User
from ..services.common import SHARE_SCOPES, audit, has_consent, notify, primaries_of, relatives, set_consent
from ..services.reminders import agenda, day_range
from .auth import one_time, short_code, use_token
from .deps import DB, In, Me, fail, group_of, limit
from .users import device_out

router = APIRouter(prefix="/family", tags=["Keluarga"])


class PairIn(In):
    name: str = Field(min_length=2, max_length=100, description="Nama orang yang akan memakai ponsel")


class InviteIn(In):
    role: Literal["family", "caregiver"]
    ends_on: date | None = None


class AcceptIn(In):
    token: str = Field(max_length=100)


class PermissionsIn(In):
    scopes: dict[str, bool]


class CheckIn(In):
    user_id: uuid.UUID


@router.post("/pairing", status_code=201, dependencies=[limit("pairing", 10, 300)])
def pairing(body: PairIn, me: Me, db: DB):
    """Keluarga menyiapkan akun untuk orang tua. Kodenya dimasukkan di ponsel orang tua."""
    if me.role == "user":
        fail(403, "Fitur ini untuk anggota keluarga atau pendamping.")
    g = db.scalar(select(FamilyGroup).where(FamilyGroup.owner_id == me.id, FamilyGroup.primary_id.is_(None)))
    if not g:
        g = FamilyGroup(name=f"Keluarga {body.name}", owner_id=me.id)
        db.add(g)
        db.flush()
        db.add(FamilyMember(group_id=g.id, user_id=me.id, member_role="caregiver" if me.role == "caregiver" else "family"))
    g.name = f"Keluarga {body.name}"
    db.execute(update(OneTimeToken).where(OneTimeToken.group_id == g.id, OneTimeToken.used_at.is_(None)).values(used_at=now()))
    code = short_code(db, "pair", group_id=g.id, data={"name": body.name})
    audit(db, "family.pairing_code", me.id, group=str(g.id))
    db.commit()
    return {"code": code, "expires_in": 900}


@router.post("/invite", status_code=201, dependencies=[limit("invite", 20, 300)])
def invite(body: InviteIn, me: Me, db: DB):
    """Hanya pengguna utama yang dapat mengundang orang ke lingkarannya."""
    if me.role != "user":
        fail(403, "Hanya pengguna utama yang dapat mengundang.")
    g = group_of(db, me.id)
    if not g:
        g = FamilyGroup(name=f"Keluarga {me.name}", owner_id=me.id, primary_id=me.id)
        db.add(g)
        db.flush()
        db.add(FamilyMember(group_id=g.id, user_id=me.id, member_role="primary"))
    raw = one_time(db, "invite", 60 * 24 * 3, group_id=g.id, data={"role": body.role, "ends_on": body.ends_on.isoformat() if body.ends_on else None})
    audit(db, "family.invited", me.id, role=body.role)
    db.commit()
    return {"token": raw, "path": f"/undangan?token={raw}", "expires_in": 259200}


@router.post("/accept", dependencies=[limit("accept", 20, 300)])
def accept(body: AcceptIn, me: Me, db: DB):
    if me.role not in ("family", "caregiver"):
        fail(403, "Undangan ini untuk akun keluarga atau pendamping.")
    t = use_token(db, "invite", body.token)
    if not t:
        fail(400, "Undangan sudah tidak berlaku. Minta undangan baru.", "bad_token")
    g, role = db.get(FamilyGroup, t.group_id), t.data["role"]
    if db.scalar(select(FamilyMember.id).where(FamilyMember.group_id == g.id, FamilyMember.user_id == me.id)):
        fail(409, "Anda sudah bergabung.")
    db.add(FamilyMember(group_id=g.id, user_id=me.id, member_role=role))
    if role == "caregiver":
        db.add(CaregiverAssignment(primary_id=g.primary_id, caregiver_id=me.id, ends_on=date.fromisoformat(t.data["ends_on"]) if t.data["ends_on"] else None))
    owner = db.get(User, g.primary_id)
    notify(db, owner.id, "family", f"{me.name} bergabung", "Belum ada data yang dibagikan. Atur izinnya di halaman Keluarga.")
    audit(db, "family.joined", me.id, owner.id, role=role)
    db.commit()
    return {"name": owner.name}


@router.get("/members")
def members(me: Me, db: DB):
    """Untuk pengguna utama: siapa saja yang ada di lingkarannya dan apa yang mereka lihat."""
    out = []
    for u, role in relatives(db, me.id):
        scopes = db.scalars(select(ConsentRecord.scope).where(ConsentRecord.user_id == me.id, ConsentRecord.grantee_id == u.id, ConsentRecord.revoked_at.is_(None))).all()
        ends = db.scalar(select(CaregiverAssignment.ends_on).where(CaregiverAssignment.primary_id == me.id, CaregiverAssignment.caregiver_id == u.id, CaregiverAssignment.revoked_at.is_(None)))
        contact = db.scalar(select(EmergencyContact.id).where(EmergencyContact.user_id == me.id, EmergencyContact.linked_user_id == u.id))
        out.append({"id": u.id, "name": u.name, "role": role, "phone": u.profile.phone, "scopes": {k: k in scopes for k in SHARE_SCOPES}, "ends_on": ends, "is_contact": bool(contact)})
    return out


@router.get("/scopes")
def scopes():
    return SHARE_SCOPES


@router.patch("/members/{member_id}/permissions")
def permissions(member_id: uuid.UUID, body: PermissionsIn, me: Me, db: DB):
    if member_id not in {u.id for u, _ in relatives(db, me.id)}:
        fail(404, "Orang ini bukan anggota keluarga Anda.", "not_found")
    if set(body.scopes) - set(SHARE_SCOPES):
        fail(422, "Jenis izin tidak dikenal.")
    for scope, granted in body.scopes.items():
        set_consent(db, me.id, scope, granted, member_id)
    db.commit()
    return members(me, db)


@router.delete("/members/{member_id}", status_code=204)
def remove(member_id: uuid.UUID, me: Me, db: DB):
    """Pengguna utama mengeluarkan anggota, atau anggota keluar sendiri (member_id = pengguna utama)."""
    primary, member = (me.id, member_id) if me.role == "user" else (member_id, me.id)
    g = group_of(db, primary)
    if not g or not db.scalar(select(FamilyMember.id).where(FamilyMember.group_id == g.id, FamilyMember.user_id == member, FamilyMember.member_role != "primary")):
        fail(404, "Anggota tidak ditemukan.", "not_found")
    for scope in SHARE_SCOPES:
        set_consent(db, primary, scope, False, member)
    db.execute(delete(FamilyMember).where(FamilyMember.group_id == g.id, FamilyMember.user_id == member))
    db.execute(update(CaregiverAssignment).where(CaregiverAssignment.primary_id == primary, CaregiverAssignment.caregiver_id == member).values(revoked_at=now()))
    db.execute(update(EmergencyContact).where(EmergencyContact.user_id == primary, EmergencyContact.linked_user_id == member).values(linked_user_id=None))
    if g.owner_id == member:
        g.owner_id = primary
    audit(db, "family.removed", me.id, primary, member=str(member))
    db.commit()


@router.get("/overview")
def overview(me: Me, db: DB):
    """Ringkasan untuk keluarga dan pendamping. Bagian yang tidak dibagikan bernilai null."""
    out = []
    for p in primaries_of(db, me.id):
        def can(scope, owner=p):
            return has_consent(db, owner.id, scope, me.id)
        start, end = day_range(p.profile.timezone)
        items = None
        if can("reminders.view"):
            show = can("reminders.log")
            items = [i | ({} if show else {"status": None, "acted_at": None}) for i in agenda(db, p, start, end)]
        is_contact = db.scalar(select(EmergencyContact.id).where(EmergencyContact.user_id == p.id, EmergencyContact.linked_user_id == me.id))
        events = db.scalars(select(EmergencyEvent).where(EmergencyEvent.user_id == p.id, EmergencyEvent.status.not_in(["countdown", "cancelled"]))
                            .order_by(EmergencyEvent.created_at.desc()).limit(5)).all() if is_contact else None
        safety = db.scalars(select(SafetyEvent).where(SafetyEvent.user_id == p.id, SafetyEvent.created_at > now() - timedelta(days=30)).order_by(SafetyEvent.created_at.desc()).limit(10)).all() if can("safety.view") else None
        out.append({"id": p.id, "name": p.name, "phone": p.profile.phone if is_contact else None, "timezone": p.profile.timezone, "can_propose": can("reminders.propose"),
                    "last_active_at": p.last_active_at if can("activity.view") else None, "activity_shared": can("activity.view"), "agenda": items,
                    "devices": [device_out(d) for d in db.scalars(select(Device).where(Device.user_id == p.id, Device.revoked_at.is_(None)))] if can("device.status") else None,
                    "emergencies": [{"id": e.id, "status": e.status, "is_drill": e.is_drill, "created_at": e.created_at, "responder": e.responder} for e in events] if events is not None else None,
                    "safety": [{"id": s.id, "signal": s.signal, "status": s.status, "resolution": s.resolution, "created_at": s.created_at} for s in safety] if safety is not None else None})
    pending = db.scalar(select(FamilyGroup.name).where(FamilyGroup.owner_id == me.id, FamilyGroup.primary_id.is_(None)))
    return {"people": out, "waiting": pending}


@router.post("/check-in", dependencies=[limit("checkin", 20, 300)])
def ask(body: CheckIn, me: Me, db: DB):
    """Keluarga meminta kabar."""
    if body.user_id not in {p.id for p in primaries_of(db, me.id)}:
        fail(404, "Data tidak ditemukan.", "not_found")
    notify(db, body.user_id, "checkin", f"{me.name} menanyakan kabar Anda", "Tekan “Saya baik” untuk membalas.", {"from": str(me.id)})
    db.commit()
    return {"message": "Pertanyaan sudah dikirim."}


@router.post("/check-in/reply")
def reply(body: CheckIn, me: Me, db: DB):
    if body.user_id not in {u.id for u, _ in relatives(db, me.id)}:
        fail(404, "Data tidak ditemukan.", "not_found")
    notify(db, body.user_id, "message", f"Kabar dari {me.name}", "Saya baik.", {"user_id": str(me.id)})
    db.commit()
    return {"message": "Balasan sudah dikirim."}

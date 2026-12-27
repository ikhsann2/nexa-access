"""Pemantauan keselamatan. Satu sinyal selalu berstatus 'belum terverifikasi' sampai seseorang memastikannya."""
import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.security import now
from ..models import Device, EmergencyEvent, SafetyEvent, User, UserPreference
from . import emergency
from .common import audit, has_consent, notify, relatives, zone

ASK = timedelta(minutes=2)
TEXT = {"impact": "Ada gerakan yang tidak biasa. Kami belum bisa memastikan.", "inactivity": "Belum ada aktivitas untuk beberapa waktu. Kami belum bisa memastikan."}


def open_event(db: Session, user: User, signal: str, device_id=None) -> SafetyEvent | None:
    recent = db.scalar(select(SafetyEvent.id).where(SafetyEvent.user_id == user.id, SafetyEvent.status == "unverified"))
    if recent:
        return None
    e = SafetyEvent(user_id=user.id, device_id=device_id, signal=signal, status="unverified", ask_until=now() + ASK)
    db.add(e)
    db.flush()
    notify(db, user.id, "safety_ask", "Apakah Anda baik-baik saja?", TEXT[signal], {"safety_id": str(e.id)})
    audit(db, "safety.detected", None, user.id, signal=signal, event=str(e.id))
    return e


def escalate(db: Session, e: SafetyEvent, source: str) -> EmergencyEvent:
    e.status = "emergency"
    sos = EmergencyEvent(user_id=e.user_id, idempotency_key=f"safety-{e.id}", source=source, send_at=now())
    db.add(sos)
    db.flush()
    emergency.dispatch(db, sos)
    return sos


def tick(db: Session):
    if not get_settings().safety_monitoring:
        return
    t = now()
    for e in db.scalars(select(SafetyEvent).where(SafetyEvent.status == "unverified", SafetyEvent.family_asked_at.is_(None), SafetyEvent.ask_until <= t).with_for_update(skip_locked=True)):
        user = db.get(User, e.user_id)
        e.family_asked_at = t
        for person, _ in relatives(db, e.user_id):
            if has_consent(db, e.user_id, "safety.view", person.id):
                notify(db, person.id, "safety_check", f"Mohon periksa {user.name}", f"{TEXT[e.signal]} {user.name} belum menjawab pertanyaan kami.", {"safety_id": str(e.id), "user_id": str(user.id)})
    for user in db.scalars(select(User).join(UserPreference, UserPreference.user_id == User.id).where(UserPreference.inactivity_enabled, User.deleted_at.is_(None))).unique():
        local = t.astimezone(zone(user.profile.timezone))
        p = user.prefs
        # Dihitung sejak jam aktif dimulai, agar tidur malam tidak dianggap janggal.
        opened = local.replace(hour=p.active_from.hour, minute=p.active_from.minute, second=0, microsecond=0)
        if not p.active_from <= local.time() <= p.active_until:
            continue
        last = max(filter(None, [user.last_active_at, opened, db.scalar(select(func.max(SafetyEvent.created_at)).where(SafetyEvent.user_id == user.id, SafetyEvent.signal == "inactivity"))]))
        if t - last >= timedelta(hours=p.inactivity_hours):
            open_event(db, user, "inactivity")
    for d in db.scalars(select(Device).where(Device.kind == "sensor", Device.revoked_at.is_(None), Device.last_seen_at < t - timedelta(minutes=30), Device.offline_notified_at.is_(None))):
        d.offline_notified_at = t
        notify(db, d.user_id, "device", "Sensor tidak terpantau", f"{d.name} tidak mengirim kabar sejak lebih dari 30 menit lalu.", {"device_id": str(d.id)})


def parse_id(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except ValueError:
        return None

import logging
import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..core.db import SessionLocal, after_commit
from ..core.security import now
from ..models import AuditLog, CaregiverAssignment, ConsentRecord, ErrorLog, FamilyGroup, FamilyMember, Notification, SecurityEvent, User
from .realtime import hub

log = logging.getLogger("nexa")

# Izin kepada orang tertentu
SHARE_SCOPES = {
    "reminders.view": "Melihat pengingat saya",
    "reminders.log": "Melihat apakah pengingat sudah dikonfirmasi",
    "reminders.propose": "Mengusulkan pengingat baru untuk saya",
    "activity.view": "Melihat kapan saya terakhir aktif",
    "location.sos": "Menerima lokasi saya saat SOS",
    "device.status": "Melihat status perangkat saya",
    "safety.view": "Menerima kabar kejadian keselamatan",
}
# Izin kepada aplikasi
SYSTEM_SCOPES = {
    "microphone": "Memakai mikrofon saat saya menekan tombol bicara",
    "camera": "Memakai kamera saat saya membuka asisten kamera",
    "location": "Mengambil lokasi saat saya mengaktifkan SOS",
    "ai_processing": "Mengirim ucapan atau foto ke layanan AI luar untuk dijawab",
}


def audit(db: Session, action: str, actor=None, subject=None, **detail):
    db.add(AuditLog(action=action, actor_id=actor, subject_id=subject or actor, detail=detail))


def security_event(db: Session, kind: str, user_id=None, ip=None, **detail):
    db.add(SecurityEvent(kind=kind, user_id=user_id, ip=ip, detail=detail))


def record_error(source: str, error: Exception | str):
    """Disimpan terpisah dari transaksi utama. Pesannya tidak memuat isi data pengguna."""
    text = error if isinstance(error, str) else type(error).__name__
    log.error("%s: %s", source, text)
    try:
        with SessionLocal.begin() as db:
            db.add(ErrorLog(source=source, message=text[:300]))
    except Exception:
        log.exception("Gagal menyimpan catatan kesalahan")


def has_consent(db: Session, owner: uuid.UUID, scope: str, grantee: uuid.UUID | None = None) -> bool:
    q = select(ConsentRecord.id).where(ConsentRecord.user_id == owner, ConsentRecord.scope == scope, ConsentRecord.revoked_at.is_(None))
    q = q.where(ConsentRecord.grantee_id == grantee if grantee else ConsentRecord.grantee_id.is_(None))
    if db.scalar(q) is None:
        return False
    return grantee is None or grantee in {u.id for u, _ in relatives(db, owner)}


def set_consent(db: Session, owner: uuid.UUID, scope: str, granted: bool, grantee: uuid.UUID | None = None):
    q = select(ConsentRecord).where(ConsentRecord.user_id == owner, ConsentRecord.scope == scope, ConsentRecord.revoked_at.is_(None),
                                    ConsentRecord.grantee_id == grantee if grantee else ConsentRecord.grantee_id.is_(None))
    current = db.scalar(q)
    if granted and not current:
        db.add(ConsentRecord(user_id=owner, grantee_id=grantee, scope=scope))
    elif not granted and current:
        current.revoked_at = now()
    else:
        return
    audit(db, "consent.granted" if granted else "consent.revoked", owner, owner, scope=scope, grantee=str(grantee) if grantee else None)
    if grantee:
        after_commit(db, lambda: hub.publish(grantee, "family"))


def relatives(db: Session, primary: uuid.UUID) -> list[tuple[User, str]]:
    """Keluarga dan pendamping yang masih berlaku untuk seorang pengguna utama."""
    today = datetime.now(UTC).date()
    ended = select(CaregiverAssignment.caregiver_id).where(
        CaregiverAssignment.primary_id == primary,
        or_(CaregiverAssignment.revoked_at.is_not(None), CaregiverAssignment.ends_on < today))
    rows = db.execute(
        select(User, FamilyMember.member_role).join(FamilyMember, FamilyMember.user_id == User.id)
        .join(FamilyGroup, FamilyGroup.id == FamilyMember.group_id)
        .where(FamilyGroup.primary_id == primary, FamilyMember.member_role != "primary", User.deleted_at.is_(None),
               ~((FamilyMember.member_role == "caregiver") & User.id.in_(ended)))).unique().all()
    return [(u, r) for u, r in rows]


def primaries_of(db: Session, member: uuid.UUID) -> list[User]:
    rows = db.scalars(select(User).join(FamilyGroup, FamilyGroup.primary_id == User.id)
                      .join(FamilyMember, FamilyMember.group_id == FamilyGroup.id)
                      .where(FamilyMember.user_id == member, FamilyMember.member_role != "primary", User.deleted_at.is_(None))).unique().all()
    return [p for p in rows if member in {u.id for u, _ in relatives(db, p.id)}]


def notify(db: Session, user_id: uuid.UUID, kind: str, title: str, body: str, data: dict | None = None, delivery_id=None) -> Notification:
    from .channels import push_to_devices
    n = Notification(user_id=user_id, kind=kind, title=title, body=body, data=data or {}, delivery_id=delivery_id)
    db.add(n)
    db.flush()
    after_commit(db, lambda: hub.publish(user_id, "notification", id=n.id, kind=kind))
    after_commit(db, lambda: push_to_devices(user_id, title, body, {"id": str(n.id), "kind": kind, **(data or {})}))
    return n


def zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except Exception:
        return ZoneInfo("Asia/Jakarta")


def touch(user: User) -> bool:
    if not user.last_active_at or now() - user.last_active_at > timedelta(minutes=1):
        user.last_active_at = now()
        return True
    return False

import uuid
from datetime import date, datetime, time

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Time, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .core.db import Base
from .core.security import Encrypted

TZ = DateTime(timezone=True)


def pk():
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


def fk(target: str, null: bool = False, on: str = "CASCADE", index: bool = True):
    return mapped_column(UUID(as_uuid=True), ForeignKey(target, ondelete=on), nullable=null, index=index)


class Stamp:
    created_at: Mapped[datetime] = mapped_column(TZ, server_default=func.now())


class Stamps(Stamp):
    updated_at: Mapped[datetime] = mapped_column(TZ, server_default=func.now(), onupdate=func.now())


class User(Stamps, Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = pk()
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16))  # user | family | caregiver | admin
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    email_verified_at: Mapped[datetime | None] = mapped_column(TZ)
    mfa_secret: Mapped[str | None] = mapped_column(Encrypted)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    last_active_at: Mapped[datetime | None] = mapped_column(TZ)
    deleted_at: Mapped[datetime | None] = mapped_column(TZ)
    profile: Mapped["UserProfile"] = relationship(cascade="all, delete-orphan", lazy="joined")
    prefs: Mapped["UserPreference"] = relationship(cascade="all, delete-orphan", lazy="joined")

    @property
    def name(self) -> str:
        return self.profile.full_name


class UserProfile(Stamps, Base):
    __tablename__ = "user_profiles"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str | None] = mapped_column(Encrypted)
    region: Mapped[str | None] = mapped_column(String(100))
    timezone: Mapped[str] = mapped_column(String(40), default="Asia/Jakarta")


class UserPreference(Stamps, Base):
    __tablename__ = "user_preferences"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    font_scale: Mapped[float] = mapped_column(Float, default=1.0)
    high_contrast: Mapped[bool] = mapped_column(Boolean, default=False)
    reduced_motion: Mapped[bool] = mapped_column(Boolean, default=False)
    simple_mode: Mapped[bool] = mapped_column(Boolean, default=False)
    speech_rate: Mapped[float] = mapped_column(Float, default=0.9)
    speech_volume: Mapped[float] = mapped_column(Float, default=1.0)
    speak_answers: Mapped[bool] = mapped_column(Boolean, default=True)
    sos_method: Mapped[str] = mapped_column(String(10), default="hold")  # hold | double | single
    sos_countdown: Mapped[int] = mapped_column(Integer, default=5)
    emergency_number: Mapped[str] = mapped_column(String(20), default="112")
    save_conversations: Mapped[bool] = mapped_column(Boolean, default=True)
    inactivity_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    inactivity_hours: Mapped[int] = mapped_column(Integer, default=6)
    active_from: Mapped[time] = mapped_column(Time, default=time(7))
    active_until: Mapped[time] = mapped_column(Time, default=time(20))


class AuthSession(Stamp, Base):
    __tablename__ = "auth_sessions"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    prev_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    rotated_at: Mapped[datetime | None] = mapped_column(TZ)
    user_agent: Mapped[str | None] = mapped_column(String(200))
    expires_at: Mapped[datetime] = mapped_column(TZ)
    revoked_at: Mapped[datetime | None] = mapped_column(TZ)


class OneTimeToken(Stamp, Base):
    __tablename__ = "one_time_tokens"
    id: Mapped[uuid.UUID] = pk()
    purpose: Mapped[str] = mapped_column(String(16))  # verify | reset | pair | link | invite
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[uuid.UUID | None] = fk("users.id", null=True)
    group_id: Mapped[uuid.UUID | None] = fk("family_groups.id", null=True)
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    expires_at: Mapped[datetime] = mapped_column(TZ)
    used_at: Mapped[datetime | None] = mapped_column(TZ)


class FamilyGroup(Stamps, Base):
    __tablename__ = "family_groups"
    id: Mapped[uuid.UUID] = pk()
    name: Mapped[str] = mapped_column(String(100))
    owner_id: Mapped[uuid.UUID] = fk("users.id")
    primary_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)


class FamilyMember(Stamp, Base):
    __tablename__ = "family_members"
    __table_args__ = (UniqueConstraint("group_id", "user_id"),)
    id: Mapped[uuid.UUID] = pk()
    group_id: Mapped[uuid.UUID] = fk("family_groups.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    member_role: Mapped[str] = mapped_column(String(12))  # primary | family | caregiver


class CaregiverAssignment(Stamp, Base):
    __tablename__ = "caregiver_assignments"
    id: Mapped[uuid.UUID] = pk()
    primary_id: Mapped[uuid.UUID] = fk("users.id")
    caregiver_id: Mapped[uuid.UUID] = fk("users.id")
    ends_on: Mapped[date | None] = mapped_column(Date)
    revoked_at: Mapped[datetime | None] = mapped_column(TZ)


class ConsentRecord(Stamp, Base):
    """Satu baris per persetujuan. Pencabutan mengisi revoked_at, sehingga riwayat tetap ada."""

    __tablename__ = "consent_records"
    __table_args__ = (Index("ix_consent_active", "user_id", "grantee_id", "scope", unique=True,
                            postgresql_where="revoked_at IS NULL", postgresql_nulls_not_distinct=True),)
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    grantee_id: Mapped[uuid.UUID | None] = fk("users.id", null=True)
    scope: Mapped[str] = mapped_column(String(32))
    text_version: Mapped[str] = mapped_column(String(12), default="2026-12")
    revoked_at: Mapped[datetime | None] = mapped_column(TZ)


class Device(Stamps, Base):
    __tablename__ = "devices"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    name: Mapped[str] = mapped_column(String(80))
    kind: Mapped[str] = mapped_column(String(12))  # phone | sensor
    platform: Mapped[str | None] = mapped_column(String(20))
    push_token: Mapped[str | None] = mapped_column(String(200))
    key_hash: Mapped[str | None] = mapped_column(String(64))
    battery: Mapped[int | None] = mapped_column(Integer)
    last_seen_at: Mapped[datetime | None] = mapped_column(TZ)
    offline_notified_at: Mapped[datetime | None] = mapped_column(TZ)
    revoked_at: Mapped[datetime | None] = mapped_column(TZ)


class DevicePermission(Stamps, Base):
    __tablename__ = "device_permissions"
    __table_args__ = (UniqueConstraint("device_id", "permission"),)
    id: Mapped[uuid.UUID] = pk()
    device_id: Mapped[uuid.UUID] = fk("devices.id")
    permission: Mapped[str] = mapped_column(String(24))  # signals | notifications | exact_alarm
    granted: Mapped[bool] = mapped_column(Boolean)


class Reminder(Stamps, Base):
    __tablename__ = "reminders"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    created_by: Mapped[uuid.UUID | None] = fk("users.id", null=True, on="SET NULL")
    title: Mapped[str] = mapped_column(Encrypted)
    kind: Mapped[str] = mapped_column(String(12))  # activity | medication | water | appointment
    instructions: Mapped[str | None] = mapped_column(Encrypted)
    start_date: Mapped[date] = mapped_column(Date)
    at_time: Mapped[time] = mapped_column(Time)
    recurrence: Mapped[str] = mapped_column(String(8), default="once")  # once | daily | weekly
    weekdays: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list)  # 0 = Senin
    timezone: Mapped[str] = mapped_column(String(40), default="Asia/Jakarta")
    grace_minutes: Mapped[int] = mapped_column(Integer, default=30)
    notify_family: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(10), default="active", index=True)  # draft | active | paused
    deleted_at: Mapped[datetime | None] = mapped_column(TZ)


class ReminderLog(Stamps, Base):
    __tablename__ = "reminder_logs"
    __table_args__ = (UniqueConstraint("reminder_id", "due_at"),)
    id: Mapped[uuid.UUID] = pk()
    reminder_id: Mapped[uuid.UUID] = fk("reminders.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    due_at: Mapped[datetime] = mapped_column(TZ, index=True)
    status: Mapped[str] = mapped_column(String(12), default="pending", index=True)  # pending | done | snoozed | skipped | unconfirmed
    snoozed_until: Mapped[datetime | None] = mapped_column(TZ)
    acted_at: Mapped[datetime | None] = mapped_column(TZ)
    family_notified_at: Mapped[datetime | None] = mapped_column(TZ)


class EmergencyContact(Stamps, Base):
    __tablename__ = "emergency_contacts"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    name: Mapped[str] = mapped_column(String(100))
    relation: Mapped[str | None] = mapped_column(String(50))
    phone: Mapped[str] = mapped_column(Encrypted)
    email: Mapped[str | None] = mapped_column(Encrypted)
    linked_user_id: Mapped[uuid.UUID | None] = fk("users.id", null=True, on="SET NULL")
    priority: Mapped[int] = mapped_column(Integer, default=1)
    verified_at: Mapped[datetime | None] = mapped_column(TZ)  # diisi saat kontak menanggapi latihan


class EmergencyEvent(Stamps, Base):
    __tablename__ = "emergency_events"
    __table_args__ = (UniqueConstraint("user_id", "idempotency_key"),)
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    idempotency_key: Mapped[str] = mapped_column(String(64))
    is_drill: Mapped[bool] = mapped_column(Boolean, default=False)
    source: Mapped[str] = mapped_column(String(12), default="button")
    # countdown | sending | delivered | unconfirmed | failed | acknowledged | closed | cancelled
    status: Mapped[str] = mapped_column(String(14), default="countdown", index=True)
    send_at: Mapped[datetime] = mapped_column(TZ)
    level: Mapped[int] = mapped_column(Integer, default=0)
    next_check_at: Mapped[datetime | None] = mapped_column(TZ)
    location: Mapped[str | None] = mapped_column(Encrypted)  # JSON lat, lng, akurasi
    location_at: Mapped[datetime | None] = mapped_column(TZ)
    responder: Mapped[str | None] = mapped_column(String(100))
    acknowledged_at: Mapped[datetime | None] = mapped_column(TZ)
    closed_at: Mapped[datetime | None] = mapped_column(TZ)
    deliveries: Mapped[list["EmergencyDelivery"]] = relationship(cascade="all, delete-orphan", order_by="EmergencyDelivery.created_at")


class EmergencyDelivery(Stamps, Base):
    __tablename__ = "emergency_deliveries"
    id: Mapped[uuid.UUID] = pk()
    event_id: Mapped[uuid.UUID] = fk("emergency_events.id")
    contact_id: Mapped[uuid.UUID | None] = fk("emergency_contacts.id", null=True, on="SET NULL")
    contact_name: Mapped[str] = mapped_column(String(100))
    channel: Mapped[str] = mapped_column(String(8))  # app | sms | email
    level: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(10), default="queued")  # queued | accepted | delivered | failed
    provider_ref: Mapped[str | None] = mapped_column(String(80), index=True)
    error: Mapped[str | None] = mapped_column(String(200))
    delivered_at: Mapped[datetime | None] = mapped_column(TZ)


class SafetyEvent(Stamps, Base):
    __tablename__ = "safety_events"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    device_id: Mapped[uuid.UUID | None] = fk("devices.id", null=True, on="SET NULL")
    signal: Mapped[str] = mapped_column(String(16))  # impact | inactivity
    status: Mapped[str] = mapped_column(String(12), default="unverified", index=True)  # detected | unverified | confirmed | emergency
    resolution: Mapped[str | None] = mapped_column(String(100))
    ask_until: Mapped[datetime | None] = mapped_column(TZ)
    family_asked_at: Mapped[datetime | None] = mapped_column(TZ)


class VisionSession(Stamp, Base):
    __tablename__ = "vision_sessions"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    mode: Mapped[str] = mapped_column(String(10))  # read | describe | objects
    engine: Mapped[str] = mapped_column(String(40))
    result: Mapped[str] = mapped_column(Encrypted)
    confidence: Mapped[float | None] = mapped_column(Float)
    duration_ms: Mapped[int] = mapped_column(Integer)


class AgentSession(Stamps, Base):
    __tablename__ = "agent_sessions"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    title: Mapped[str] = mapped_column(Encrypted)


class AgentMessage(Stamp, Base):
    __tablename__ = "agent_messages"
    id: Mapped[uuid.UUID] = pk()
    session_id: Mapped[uuid.UUID] = fk("agent_sessions.id")
    role: Mapped[str] = mapped_column(String(10))
    content: Mapped[str] = mapped_column(Encrypted)
    engine: Mapped[str | None] = mapped_column(String(60))


class AgentAction(Stamps, Base):
    __tablename__ = "agent_actions"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    session_id: Mapped[uuid.UUID | None] = fk("agent_sessions.id", null=True, on="SET NULL")
    agent: Mapped[str] = mapped_column(String(24), index=True)
    tool: Mapped[str] = mapped_column(String(32))
    args: Mapped[str] = mapped_column(Encrypted)
    summary: Mapped[str] = mapped_column(Encrypted)
    risk: Mapped[str] = mapped_column(String(8))
    basis: Mapped[str] = mapped_column(String(120))  # dasar izin atau alasan penolakan
    status: Mapped[str] = mapped_column(String(10), index=True)  # proposed | executed | rejected | blocked | failed
    stages: Mapped[list] = mapped_column(JSONB, default=list)
    result: Mapped[str | None] = mapped_column(Encrypted)
    expires_at: Mapped[datetime | None] = mapped_column(TZ)


class AgentPermission(Stamps, Base):
    __tablename__ = "agent_permissions"
    __table_args__ = (UniqueConstraint("agent", "tool"),)
    id: Mapped[uuid.UUID] = pk()
    agent: Mapped[str] = mapped_column(String(24))
    tool: Mapped[str] = mapped_column(String(32))  # "*" = seluruh agent
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class Notification(Stamp, Base):
    __tablename__ = "notifications"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(Encrypted)
    body: Mapped[str] = mapped_column(Encrypted)
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    delivery_id: Mapped[uuid.UUID | None] = fk("emergency_deliveries.id", null=True)
    received_at: Mapped[datetime | None] = mapped_column(TZ)  # perangkat melaporkan sudah menerima
    read_at: Mapped[datetime | None] = mapped_column(TZ)


class Subscription(Stamps, Base):
    __tablename__ = "subscriptions"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    plan: Mapped[str] = mapped_column(String(16), default="free")
    status: Mapped[str] = mapped_column(String(12), default="active")


class SupportMessage(Stamp, Base):
    __tablename__ = "support_messages"
    id: Mapped[uuid.UUID] = pk()
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(Encrypted)
    message: Mapped[str] = mapped_column(Encrypted)


class AuditLog(Stamp, Base):
    """Tanpa foreign key agar catatan tetap ada setelah akun dihapus. Dilindungi trigger dari perubahan."""

    __tablename__ = "audit_logs"
    id: Mapped[uuid.UUID] = pk()
    actor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), index=True)
    subject_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), index=True)
    action: Mapped[str] = mapped_column(String(60), index=True)
    detail: Mapped[dict] = mapped_column(JSONB, default=dict)


class SecurityEvent(Stamp, Base):
    __tablename__ = "security_events"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), index=True)
    kind: Mapped[str] = mapped_column(String(40), index=True)
    ip: Mapped[str | None] = mapped_column(String(64))
    detail: Mapped[dict] = mapped_column(JSONB, default=dict)


class ErrorLog(Stamp, Base):
    __tablename__ = "error_logs"
    id: Mapped[uuid.UUID] = pk()
    source: Mapped[str] = mapped_column(String(60))
    message: Mapped[str] = mapped_column(String(300))

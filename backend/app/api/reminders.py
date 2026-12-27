import uuid
from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import AwareDatetime, Field, model_validator
from sqlalchemy import func, select

from ..core.security import now
from ..models import Reminder, ReminderLog, User
from ..services.common import audit, has_consent, notify
from ..services.reminders import agenda, day_range, occurrences, set_status
from .deps import DB, In, Me, fail, own, shared_user

router = APIRouter(prefix="/reminders", tags=["Pengingat"])


class ReminderIn(In):
    title: str = Field(min_length=1, max_length=120)
    kind: Literal["activity", "medication", "water", "appointment"]
    instructions: str | None = Field(None, max_length=500)
    start_date: date
    at_time: time
    recurrence: Literal["once", "daily", "weekly"] = "once"
    weekdays: list[int] = Field(default_factory=list, max_length=7)
    grace_minutes: int = Field(30, ge=5, le=240)
    notify_family: bool = False
    for_user: uuid.UUID | None = None

    @model_validator(mode="after")
    def check(self):
        self.weekdays = sorted(set(self.weekdays))
        if self.recurrence == "weekly" and not self.weekdays:
            raise ValueError("Pilih minimal satu hari")
        if any(not 0 <= d <= 6 for d in self.weekdays):
            raise ValueError("Hari tidak sah")
        self.at_time = self.at_time.replace(tzinfo=None, microsecond=0)
        return self


class ReminderPatch(In):
    title: str | None = Field(None, min_length=1, max_length=120)
    kind: Literal["activity", "medication", "water", "appointment"] | None = None
    instructions: str | None = Field(None, max_length=500)
    start_date: date | None = None
    at_time: time | None = None
    recurrence: Literal["once", "daily", "weekly"] | None = None
    weekdays: list[int] | None = Field(None, max_length=7)
    grace_minutes: int | None = Field(None, ge=5, le=240)
    notify_family: bool | None = None
    status: Literal["active", "paused"] | None = None


class ConfirmIn(In):
    due_at: AwareDatetime
    status: Literal["done", "snoozed", "skipped"]
    acted_at: AwareDatetime | None = None  # diisi aplikasi bila konfirmasi dilakukan saat offline


def out(r: Reminder, db=None) -> dict:
    by = db.get(User, r.created_by) if db and r.created_by and r.created_by != r.user_id else None
    return {"id": r.id, "title": r.title, "kind": r.kind, "instructions": r.instructions, "start_date": r.start_date, "at_time": r.at_time, "recurrence": r.recurrence, "weekdays": r.weekdays,
            "timezone": r.timezone, "grace_minutes": r.grace_minutes, "notify_family": r.notify_family, "status": r.status, "created_at": r.created_at, "proposed_by": by.name if by else None}


@router.post("", status_code=201)
def create(body: ReminderIn, me: Me, db: DB):
    owner = me
    if body.for_user and body.for_user != me.id:
        owner = shared_user(db, me, body.for_user, "reminders.propose")
    r = Reminder(**body.model_dump(exclude={"for_user"}), user_id=owner.id, created_by=me.id, timezone=owner.profile.timezone, status="active" if owner is me else "draft")
    db.add(r)
    db.flush()
    if owner is not me:
        notify(db, owner.id, "proposal", f"Usulan pengingat dari {me.name}", f"{r.title}, pukul {r.at_time:%H.%M}. Buka Aktivitas untuk menyetujui.", {"reminder_id": str(r.id)})
    audit(db, "reminder.created", me.id, owner.id, reminder=str(r.id), status=r.status)
    db.commit()
    return out(r, db)


@router.get("")
def listing(me: Me, db: DB, status: Literal["draft", "active", "paused"] | None = None, limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
    q = select(Reminder).where(Reminder.user_id == me.id, Reminder.deleted_at.is_(None))
    if status:
        q = q.where(Reminder.status == status)
    return {"items": [out(r, db) for r in db.scalars(q.order_by(Reminder.at_time).limit(limit).offset(offset))], "total": db.scalar(select(func.count()).select_from(q.subquery()))}


@router.get("/today")
def today(me: Me, db: DB):
    return agenda(db, me, *day_range(me.profile.timezone))


@router.get("/history")
def history(me: Me, db: DB, user_id: uuid.UUID | None = None, days: int = Query(7, ge=1, le=90)):
    owner = shared_user(db, me, user_id or me.id, "reminders.log")
    if owner.id != me.id and not has_consent(db, owner.id, "reminders.view", me.id):
        fail(404, "Data belum dibagikan kepada Anda.", "not_found")
    _, end = day_range(owner.profile.timezone)
    items = agenda(db, owner, end - timedelta(days=days), min(end, now()))
    return list(reversed(items))


@router.patch("/{reminder_id}")
def patch(reminder_id: uuid.UUID, body: ReminderPatch, me: Me, db: DB):
    r = own(db, Reminder, reminder_id, me)
    for k, v in body.model_dump(exclude_unset=True).items():
        if v is None and k != "instructions":
            continue
        setattr(r, k, v.replace(tzinfo=None, microsecond=0) if k == "at_time" else v)
    if r.recurrence == "weekly" and not (r.weekdays and all(0 <= d <= 6 for d in r.weekdays)):
        fail(422, "Pilih minimal satu hari.")
    audit(db, "reminder.updated", me.id, reminder=str(r.id))
    db.commit()
    return out(r, db)


@router.delete("/{reminder_id}", status_code=204)
def remove(reminder_id: uuid.UUID, me: Me, db: DB):
    r = own(db, Reminder, reminder_id, me)
    r.deleted_at = now()
    audit(db, "reminder.deleted", me.id, reminder=str(r.id))
    db.commit()


@router.post("/{reminder_id}/confirm")
def confirm(reminder_id: uuid.UUID, body: ConfirmIn, me: Me, db: DB):
    """Aman dipanggil berulang, sehingga konfirmasi offline dapat dikirim ulang."""
    r = own(db, Reminder, reminder_id, me)
    due: datetime = body.due_at
    if due > now() + timedelta(hours=2):
        fail(422, "Pengingat ini belum waktunya.")
    if not occurrences(r, due, due + timedelta(seconds=1)) and not db.scalar(select(ReminderLog.id).where(ReminderLog.reminder_id == r.id, ReminderLog.due_at == due)):
        fail(422, "Jadwal ini tidak ada pada pengingat tersebut.")
    e = set_status(db, r, due, body.status, min(body.acted_at, now()) if body.acted_at else None)
    db.commit()
    return {"reminder_id": r.id, "due_at": e.due_at, "status": e.status, "acted_at": e.acted_at, "snoozed_until": e.snoozed_until}

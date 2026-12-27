from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from ..core.security import now
from ..models import Reminder, ReminderLog, User
from .common import has_consent, notify, relatives, zone

SNOOZE = timedelta(minutes=10)


def occurrences(r: Reminder, start: datetime, end: datetime) -> list[datetime]:
    """Jadwal dalam rentang [start, end) menurut zona waktu pengingat."""
    tz = zone(r.timezone)
    day, last, out = start.astimezone(tz).date(), end.astimezone(tz).date(), []
    while day <= last:
        fits = day == r.start_date if r.recurrence == "once" else day >= r.start_date and (r.recurrence == "daily" or day.weekday() in r.weekdays)
        if fits:
            due = datetime.combine(day, r.at_time, tz)
            if start <= due < end:
                out.append(due)
        day += timedelta(days=1)
    return out


def day_range(tz_name: str, moment: datetime | None = None):
    local = (moment or now()).astimezone(zone(tz_name))
    start = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


def agenda(db: Session, user: User, start: datetime, end: datetime) -> list[dict]:
    rows = db.scalars(select(Reminder).where(Reminder.user_id == user.id, Reminder.deleted_at.is_(None), Reminder.status == "active")).all()
    logs = {(x.reminder_id, x.due_at): x for x in db.scalars(select(ReminderLog).where(ReminderLog.user_id == user.id, ReminderLog.due_at >= start, ReminderLog.due_at < end))}
    items = []
    for r in rows:
        for due in occurrences(r, start, end):
            entry = logs.get((r.id, due))
            # Jadwal sebelum pengingat dibuat tidak dihitung sebagai terlewat.
            if not entry and due < r.created_at - timedelta(minutes=1):
                continue
            items.append({"reminder_id": r.id, "title": r.title, "kind": r.kind, "instructions": r.instructions, "due_at": due,
                          "status": entry.status if entry else "pending", "acted_at": entry.acted_at if entry else None})
    return sorted(items, key=lambda i: i["due_at"])


def set_status(db: Session, r: Reminder, due: datetime, status: str, at: datetime | None = None) -> ReminderLog:
    entry = db.scalar(select(ReminderLog).where(ReminderLog.reminder_id == r.id, ReminderLog.due_at == due))
    if not entry:
        entry = ReminderLog(reminder_id=r.id, user_id=r.user_id, due_at=due)
        db.add(entry)
    entry.status, entry.acted_at = status, at or now()
    entry.snoozed_until = now() + SNOOZE if status == "snoozed" else None
    db.flush()
    return entry


def tick(db: Session, moment: datetime | None = None):
    """Membuat jadwal yang jatuh tempo, mengulang yang ditunda, dan menandai yang belum dikonfirmasi."""
    t = moment or now()
    for r in db.scalars(select(Reminder).where(Reminder.status == "active", Reminder.deleted_at.is_(None))):
        for due in occurrences(r, max(t - timedelta(hours=1), r.created_at - timedelta(minutes=1)), t + timedelta(seconds=1)):
            made = db.execute(insert(ReminderLog).values(reminder_id=r.id, user_id=r.user_id, due_at=due, status="pending")
                              .on_conflict_do_nothing().returning(ReminderLog.id)).scalar()
            if made:
                notify(db, r.user_id, "reminder", r.title, r.instructions or "Waktunya sekarang.", {"reminder_id": str(r.id), "due_at": due.isoformat()})
    for e in db.scalars(select(ReminderLog).where(ReminderLog.status == "snoozed", ReminderLog.snoozed_until <= t).with_for_update(skip_locked=True)):
        r = db.get(Reminder, e.reminder_id)
        e.status = "pending"
        if not r.deleted_at:
            notify(db, r.user_id, "reminder", r.title, r.instructions or "Pengingat yang tadi ditunda.", {"reminder_id": str(r.id), "due_at": e.due_at.isoformat()})
    q = select(ReminderLog, Reminder).join(Reminder, Reminder.id == ReminderLog.reminder_id).where(ReminderLog.status == "pending").with_for_update(of=ReminderLog, skip_locked=True)
    for e, r in db.execute(q):
        if t < e.due_at + timedelta(minutes=r.grace_minutes) or (e.acted_at and t < e.acted_at + SNOOZE + timedelta(minutes=r.grace_minutes)):
            continue
        e.status = "unconfirmed"
        if not r.notify_family or r.deleted_at:
            continue
        owner = db.get(User, r.user_id)
        clock = e.due_at.astimezone(zone(r.timezone)).strftime("%H.%M")
        for person, _ in relatives(db, r.user_id):
            if has_consent(db, r.user_id, "reminders.log", person.id):
                notify(db, person.id, "unconfirmed", f"Kabar dari {owner.name}", f"Pengingat pukul {clock} belum dikonfirmasi.", {"user_id": str(owner.id)})
                e.family_notified_at = t

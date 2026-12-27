import threading
import time
from datetime import timedelta

from sqlalchemy import delete, select, text, update

from ..core.db import SessionLocal
from ..core.security import now
from ..models import AgentAction, AgentMessage, AgentSession, AuditLog, AuthSession, EmergencyEvent, ErrorLog, Notification, OneTimeToken, ReminderLog, SecurityEvent, VisionSession
from . import emergency, reminders, safety
from .common import record_error


def retention(db):
    """Masa simpan sesuai PRD bagian 8.5."""
    t = now()
    month, year = t - timedelta(days=30), t - timedelta(days=365)
    db.execute(delete(AgentMessage).where(AgentMessage.created_at < month))
    db.execute(delete(AgentSession).where(AgentSession.updated_at < month))
    db.execute(delete(VisionSession).where(VisionSession.created_at < month))
    db.execute(update(EmergencyEvent).where(EmergencyEvent.closed_at < month).values(location=None, location_at=None))
    db.execute(delete(ReminderLog).where(ReminderLog.due_at < year))
    db.execute(delete(Notification).where(Notification.created_at < t - timedelta(days=90)))
    db.execute(delete(AgentAction).where(AgentAction.created_at < year))
    db.execute(delete(OneTimeToken).where(OneTimeToken.expires_at < t - timedelta(days=7)))
    db.execute(delete(AuthSession).where(AuthSession.expires_at < t))
    db.execute(delete(ErrorLog).where(ErrorLog.created_at < month))
    db.execute(delete(SecurityEvent).where(SecurityEvent.created_at < year))
    db.execute(text("SET LOCAL nexa.retention = 'on'"))
    db.execute(delete(AuditLog).where(AuditLog.created_at < year))


class Worker(threading.Thread):
    """Pekerjaan latar. Kunci baris di PostgreSQL mencegah dua proses mengerjakan hal yang sama."""

    def __init__(self):
        super().__init__(daemon=True, name="worker")
        self.stopped = threading.Event()
        self.last_ok: float = 0

    def run(self):
        due = {"sos": 0.0, "reminders": 0.0, "safety": 0.0, "retention": time.monotonic() + 60}
        jobs = {"sos": (emergency.tick, 1), "reminders": (reminders.tick, 10), "safety": (safety.tick, 15), "retention": (retention, 3600)}
        while not self.stopped.wait(0.5):
            for name, (job, every) in jobs.items():
                if time.monotonic() < due[name]:
                    continue
                due[name] = time.monotonic() + every
                try:
                    with SessionLocal() as db:
                        if db.scalar(select(text("pg_try_advisory_xact_lock(hashtext(:n))")).params(n=f"nexa-{name}")):
                            job(db)
                        db.commit()
                    self.last_ok = time.time()
                except Exception as e:
                    record_error(f"worker.{name}", e)


worker = Worker()

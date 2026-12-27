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


JOBS = {"sos": (emergency.tick, 1), "reminders": (reminders.tick, 10), "safety": (safety.tick, 15), "retention": (retention, 3600)}


def run_job(name: str) -> None:
    try:
        with SessionLocal() as db:
            if db.scalar(select(text("pg_try_advisory_xact_lock(hashtext(:n))")).params(n=f"nexa-{name}")):
                JOBS[name][0](db)
            db.commit()
    except Exception as e:
        record_error(f"worker.{name}", e)


class Pump:
    """Pengganti proses latar di hosting serverless: pekerjaan jatuh tempo dikerjakan saat ada permintaan masuk."""

    def __init__(self):
        self.next = {"sos": 0.0, "reminders": 0.0, "safety": 0.0, "retention": time.monotonic() + 600}
        self.lock = threading.Lock()

    def due(self) -> list[str]:
        t, names = time.monotonic(), []
        with self.lock:
            for name, (_, every) in JOBS.items():
                if t >= self.next[name]:
                    self.next[name] = t + every
                    names.append(name)
        return names

    def run(self, names: list[str] | None = None) -> None:
        for name in self.due() if names is None else names:
            run_job(name)
        worker.last_ok = time.time()


pump = Pump()


class Worker(threading.Thread):
    """Pekerjaan latar. Kunci baris di PostgreSQL mencegah dua proses mengerjakan hal yang sama."""

    def __init__(self):
        super().__init__(daemon=True, name="worker")
        self.stopped = threading.Event()
        self.last_ok: float = 0

    def run(self):
        while not self.stopped.wait(0.5):
            pump.run()


worker = Worker()

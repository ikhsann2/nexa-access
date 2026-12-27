"""Alur SOS dengan aturan pasti. LLM tidak pernah berada di jalur ini.

Status: countdown → sending → delivered | unconfirmed | failed → acknowledged → closed, atau cancelled.
"delivered" hanya dipakai bila perangkat penerima atau penyedia melaporkan pesan sampai.
"""
import json
import time
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.db import SessionLocal, after_commit
from ..core.security import now
from ..models import EmergencyContact, EmergencyDelivery, EmergencyEvent, User
from . import channels
from .common import audit, has_consent, notify, record_error, zone
from .realtime import hub

OPEN = ("countdown", "sending", "delivered", "unconfirmed", "failed", "acknowledged")
WAITING = ("sending", "delivered", "unconfirmed", "failed")


def changed(db: Session, e: EmergencyEvent):
    after_commit(db, lambda: hub.publish(e.user_id, "sos", id=e.id, status=e.status))


def contacts_of(db: Session, user_id) -> list[EmergencyContact]:
    return list(db.scalars(select(EmergencyContact).where(EmergencyContact.user_id == user_id).order_by(EmergencyContact.priority, EmergencyContact.created_at)))


def message(db: Session, e: EmergencyEvent, contact: EmergencyContact) -> tuple[str, str]:
    user = db.get(User, e.user_id)
    head = "INI LATIHAN. " if e.is_drill else ""
    title = f"{'LATIHAN SOS' if e.is_drill else 'SOS'} dari {user.name}"
    body = f"{head}{user.name} meminta bantuan lewat NEXA ACCESS."
    if user.profile.phone:
        body += f" Telepon: {user.profile.phone}."
    allowed = contact.linked_user_id and has_consent(db, user.id, "location.sos", contact.linked_user_id)
    if e.location and allowed:
        loc = json.loads(e.location)
        at = e.location_at.astimezone(zone(user.profile.timezone)).strftime("%H.%M")
        body += f" Lokasi pukul {at}: https://www.google.com/maps?q={loc['lat']},{loc['lng']}"
    elif allowed:
        body += " Lokasi tidak tersedia."
    return title, body


def refresh(e: EmergencyEvent):
    if e.status not in WAITING:
        return
    states = {d.status for d in e.deliveries}
    if "delivered" in states:
        e.status = "delivered"
    elif "accepted" in states:
        e.status = "unconfirmed"
    elif "queued" in states:
        e.status = "sending"
    else:
        e.status = "failed"


def dispatch(db: Session, e: EmergencyEvent):
    """Tingkat 0: aplikasi, atau SMS bila kontak tidak memakai aplikasi. Tingkat 1 ke atas: semua jalur."""
    s = get_settings()
    e.status = "sending"
    for c in contacts_of(db, e.user_id):
        title, body = message(db, e, c)
        plan = []
        if c.linked_user_id:
            plan.append("app")
        if s.sms_ready and (e.level > 0 or not c.linked_user_id):
            plan.append("sms")
        if s.email_ready and c.email and (e.level > 0 or not plan):
            plan.append("email")
        if not plan:
            plan = ["none"]
        for channel in plan:
            d = EmergencyDelivery(contact_id=c.id, contact_name=c.name, channel="sms" if channel == "none" else channel, level=e.level)
            e.deliveries.append(d)
            db.flush()
            try:
                if channel == "app":
                    notify(db, c.linked_user_id, "sos", title, body, {"event_id": str(e.id), "drill": e.is_drill}, delivery_id=d.id)
                    d.status = "accepted"
                elif channel == "email":
                    channels.send_email(c.email, title, body)
                    d.status = "accepted"
                else:
                    d.provider_ref = channels.send_sms(c.phone, body)
                    d.status = "accepted"
            except channels.ChannelError as err:
                d.status, d.error = "failed", str(err)
                if channel != "none":
                    record_error("sos", str(err))
    refresh(e)
    e.next_check_at = now() + timedelta(seconds=s.sos_escalation_seconds)
    audit(db, "sos.dispatched", None, e.user_id, event=str(e.id), level=e.level, drill=e.is_drill, status=e.status)
    changed(db, e)


def mark_delivered(db: Session, d: EmergencyDelivery):
    if d.status == "delivered":
        return
    d.status, d.delivered_at, d.error = "delivered", now(), None
    e = db.get(EmergencyEvent, d.event_id)
    refresh(e)
    changed(db, e)


def watch(event_id) -> None:
    """Hanya di serverless: menjaga satu SOS sampai selesai dieskalasi, walau ponsel pengirimnya mati."""
    end = time.monotonic() + 280
    while time.monotonic() < end:
        with SessionLocal() as db:
            tick(db)
            db.commit()
            e = db.get(EmergencyEvent, event_id)
            if not e or e.status not in ("countdown", *WAITING) or (e.status in WAITING and e.next_check_at is None):
                return
            wait = ((e.send_at if e.status == "countdown" else e.next_check_at) - now()).total_seconds()
        time.sleep(min(15, max(0.5, wait)))


def tick(db: Session):
    t = now()
    for e in db.scalars(select(EmergencyEvent).where(EmergencyEvent.status == "countdown", EmergencyEvent.send_at <= t).with_for_update(skip_locked=True)):
        dispatch(db, e)
    q = select(EmergencyEvent).where(EmergencyEvent.status.in_(WAITING), EmergencyEvent.next_check_at <= t).with_for_update(skip_locked=True)
    for e in db.scalars(q):
        if e.level + 1 >= get_settings().sos_max_level:
            e.next_check_at = None
            notify(db, e.user_id, "sos_status", "Belum ada yang menanggapi", "Telepon kontak atau layanan darurat sekarang.", {"event_id": str(e.id)})
            changed(db, e)
        else:
            e.level += 1
            dispatch(db, e)


def follow_up(db: Session, e: EmergencyEvent, text: str, skip=None):
    """Kabar susulan kepada semua kontak yang tadi dihubungi."""
    user = db.get(User, e.user_id)
    reached = {d.contact_id: d for d in e.deliveries if d.status in ("accepted", "delivered")}
    for c in contacts_of(db, e.user_id):
        if c.id not in reached or (skip and c.linked_user_id == skip):
            continue
        body = f"{'INI LATIHAN. ' if e.is_drill else ''}{text}"
        if c.linked_user_id:
            notify(db, c.linked_user_id, "sos_update", f"Kabar SOS {user.name}", body, {"event_id": str(e.id)})
        else:
            try:
                channels.send_sms(c.phone, f"{user.name}: {body}")
            except channels.ChannelError as err:
                record_error("sos_update", str(err))

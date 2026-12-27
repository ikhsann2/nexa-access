import hmac
import json
import uuid
from datetime import timedelta
from typing import Literal

import httpx
from fastapi import APIRouter, Query
from pydantic import AwareDatetime, EmailStr, Field
from sqlalchemy import func, select

from ..core.config import get_settings
from ..core.security import digest, now
from ..models import EmergencyContact, EmergencyDelivery, EmergencyEvent, SafetyEvent, User
from ..services import emergency as sos
from ..services import safety
from ..services.common import audit, has_consent, notify, record_error, relatives
from .deps import DB, In, Me, fail, limit, own

router = APIRouter(tags=["Darurat"])


class ContactIn(In):
    name: str = Field(min_length=1, max_length=100)
    relation: str | None = Field(None, max_length=50)
    phone: str = Field(pattern=r"^\+?\d{8,15}$")
    email: EmailStr | None = None
    linked_user_id: uuid.UUID | None = None
    priority: int = Field(1, ge=1, le=9)


class Location(In):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float | None = None
    at: AwareDatetime


class Trigger(In):
    idempotency_key: str = Field(min_length=8, max_length=64)
    drill: bool = False
    location: Location | None = None


class Answer(In):
    answer: Literal["ok", "help"]


def contact_out(c: EmergencyContact) -> dict:
    return {"id": c.id, "name": c.name, "relation": c.relation, "phone": c.phone, "email": c.email, "linked_user_id": c.linked_user_id, "priority": c.priority, "verified": bool(c.verified_at)}


def event_out(e: EmergencyEvent) -> dict:
    # Satu status per kontak: hasil terbaik dari semua jalur.
    rank = {"failed": 0, "queued": 1, "accepted": 2, "delivered": 3}
    people: dict = {}
    for d in e.deliveries:
        key = d.contact_id or d.contact_name
        best = people.get(key)
        if not best or rank[d.status] >= rank[best["status"]]:
            people[key] = {"contact_id": d.contact_id, "name": d.contact_name, "channel": d.channel, "status": d.status, "error": d.error, "delivered_at": d.delivered_at}
    return {"id": e.id, "status": e.status, "is_drill": e.is_drill, "source": e.source, "send_at": e.send_at, "created_at": e.created_at, "level": e.level, "contacts": list(people.values()),
            "location": json.loads(e.location) if e.location else None, "location_at": e.location_at, "responder": e.responder, "acknowledged_at": e.acknowledged_at,
            "closed_at": e.closed_at, "server_time": now(), "escalation_done": e.status in sos.WAITING and e.next_check_at is None}


@router.get("/emergency/contacts")
def contacts(me: Me, db: DB):
    return [contact_out(c) for c in sos.contacts_of(db, me.id)]


def _check_link(db, me, body: ContactIn):
    if body.linked_user_id and body.linked_user_id not in {u.id for u, _ in relatives(db, me.id)}:
        fail(404, "Orang ini bukan anggota keluarga Anda.", "not_found")


@router.post("/emergency/contacts", status_code=201)
def add_contact(body: ContactIn, me: Me, db: DB):
    if len(sos.contacts_of(db, me.id)) >= 10:
        fail(422, "Paling banyak 10 kontak.")
    _check_link(db, me, body)
    c = EmergencyContact(user_id=me.id, **body.model_dump())
    db.add(c)
    audit(db, "contact.added", me.id)
    db.commit()
    return contact_out(c)


@router.put("/emergency/contacts/{contact_id}")
def edit_contact(contact_id: uuid.UUID, body: ContactIn, me: Me, db: DB):
    c = own(db, EmergencyContact, contact_id, me)
    _check_link(db, me, body)
    if c.phone != body.phone or c.linked_user_id != body.linked_user_id:
        c.verified_at = None
    for k, v in body.model_dump().items():
        setattr(c, k, v)
    audit(db, "contact.updated", me.id)
    db.commit()
    return contact_out(c)


@router.delete("/emergency/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: uuid.UUID, me: Me, db: DB):
    db.delete(own(db, EmergencyContact, contact_id, me))
    audit(db, "contact.deleted", me.id)
    db.commit()


@router.get("/emergency/readiness")
def readiness(me: Me, db: DB):
    """Memberi tahu pengguna kontak mana yang belum dapat dijangkau, sebelum keadaan darurat terjadi."""
    s, rows = get_settings(), sos.contacts_of(db, me.id)
    reach = [{"id": c.id, "name": c.name, "channels": [k for k, ok in (("aplikasi", c.linked_user_id), ("SMS", s.sms_ready), ("email", s.email_ready and c.email)) if ok], "verified": bool(c.verified_at)} for c in rows]
    return {"contacts": reach, "reachable": sum(bool(r["channels"]) for r in reach), "sms_active": s.sms_ready, "email_active": s.email_ready, "emergency_number": me.prefs.emergency_number}


@router.post("/emergency/trigger", status_code=201)
def trigger(body: Trigger, me: Me, db: DB):
    """Tidak dibatasi rate limit khusus. Permintaan berulang mengembalikan kejadian yang sama."""
    old = db.scalar(select(EmergencyEvent).where(EmergencyEvent.user_id == me.id, EmergencyEvent.idempotency_key == body.idempotency_key))
    db.scalar(select(User.id).where(User.id == me.id).with_for_update())
    old = old or db.scalar(select(EmergencyEvent).where(EmergencyEvent.user_id == me.id, EmergencyEvent.status.in_(sos.OPEN), EmergencyEvent.is_drill == body.drill)
                           .order_by(EmergencyEvent.created_at.desc()))
    if old:
        return event_out(old)
    if not sos.contacts_of(db, me.id):
        fail(409, "Belum ada kontak darurat. Telepon layanan darurat dengan tombol di layar.", "no_contacts")
    if not body.drill:  # keadaan nyata menghentikan latihan
        for d in db.scalars(select(EmergencyEvent).where(EmergencyEvent.user_id == me.id, EmergencyEvent.is_drill, EmergencyEvent.status.in_(sos.OPEN))):
            d.status, d.closed_at = "closed", now()
    e = EmergencyEvent(user_id=me.id, idempotency_key=body.idempotency_key, is_drill=body.drill, send_at=now() + timedelta(seconds=me.prefs.sos_countdown))
    if body.location and has_consent(db, me.id, "location"):
        e.location, e.location_at = body.location.model_dump_json(include={"lat", "lng", "accuracy"}), min(body.location.at, now())
    db.add(e)
    db.flush()
    audit(db, "sos.triggered", me.id, event=str(e.id), drill=e.is_drill)
    db.commit()
    if get_settings().serverless:
        guard(e.id)
    return event_out(e)


def guard(event_id: uuid.UUID) -> None:
    """Memanggil diri sendiri sebagai permintaan terpisah, karena fungsi serverless berhenti setelah menjawab."""
    def call():
        try:
            httpx.post(f"{get_settings().public_api_url}/api/v1/emergency/watch", json={"token": digest(f"watch:{event_id}"), "event_id": str(event_id)}, timeout=httpx.Timeout(3, read=1))
        except httpx.ReadTimeout:
            pass  # memang tidak ditunggu
        except httpx.HTTPError as err:
            record_error("sos.watch", err)
    call()


class WatchIn(In):
    event_id: uuid.UUID
    token: str = Field(max_length=100)


@router.post("/emergency/watch", include_in_schema=False)
def watch(body: WatchIn):
    if not hmac.compare_digest(body.token, digest(f"watch:{body.event_id}")):
        fail(403, "Permintaan ditolak.", "forbidden")
    sos.watch(body.event_id)
    return {}


def _mine(db, event_id, me) -> EmergencyEvent:
    e = db.scalar(select(EmergencyEvent).where(EmergencyEvent.id == event_id, EmergencyEvent.user_id == me.id).with_for_update())
    return e or fail(404, "Kejadian tidak ditemukan.", "not_found")


@router.post("/emergency/events/{event_id}/send-now")
def send_now(event_id: uuid.UUID, me: Me, db: DB):
    e = _mine(db, event_id, me)
    if e.status == "countdown":
        sos.dispatch(db, e)
        db.commit()
    return event_out(e)


@router.post("/emergency/events/{event_id}/cancel")
def cancel(event_id: uuid.UUID, me: Me, db: DB):
    e = _mine(db, event_id, me)
    if e.status in sos.OPEN:
        sent = e.status != "countdown"
        e.status, e.closed_at, e.next_check_at = "cancelled", now(), None
        if sent:
            sos.follow_up(db, e, f"{me.name} membatalkan SOS dan menyatakan tidak perlu bantuan.")
        audit(db, "sos.cancelled", me.id, event=str(e.id), after_sending=sent)
        sos.changed(db, e)
        db.commit()
    return event_out(e)


@router.post("/emergency/events/{event_id}/close")
def close(event_id: uuid.UUID, me: Me, db: DB):
    e = db.scalar(select(EmergencyEvent).where(EmergencyEvent.id == event_id).with_for_update())
    if not e or (e.user_id != me.id and not _contact(db, e, me)):
        fail(404, "Kejadian tidak ditemukan.", "not_found")
    if e.status in sos.WAITING + ("acknowledged",):
        e.status, e.closed_at, e.next_check_at = "closed", now(), None
        sos.follow_up(db, e, f"SOS sudah ditutup oleh {me.name}.", skip=me.id)
        if e.user_id != me.id:
            notify(db, e.user_id, "sos_status", "SOS selesai", f"Ditutup oleh {me.name}.", {"event_id": str(e.id)})
        audit(db, "sos.closed", me.id, e.user_id, event=str(e.id))
        sos.changed(db, e)
        db.commit()
    return event_out(e)


def _contact(db, e: EmergencyEvent, me: User) -> EmergencyContact | None:
    """Kontak yang benar-benar menerima SOS ini."""
    return db.scalar(select(EmergencyContact).join(EmergencyDelivery, EmergencyDelivery.contact_id == EmergencyContact.id)
                     .where(EmergencyDelivery.event_id == e.id, EmergencyContact.linked_user_id == me.id).limit(1))


@router.get("/emergency/events/{event_id}")
def one(event_id: uuid.UUID, me: Me, db: DB):
    e = db.get(EmergencyEvent, event_id)
    c = _contact(db, e, me) if e and e.user_id != me.id else None
    if not e or (e.user_id != me.id and not c):
        fail(404, "Kejadian tidak ditemukan.", "not_found")
    out, owner = event_out(e), db.get(User, e.user_id)
    if c:
        out |= {"contacts": [], "user_name": owner.name, "user_phone": owner.profile.phone}
        if not has_consent(db, e.user_id, "location.sos", me.id):
            out |= {"location": None, "location_at": None}
    return out


@router.get("/emergency/events")
def events(me: Me, db: DB, limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
    q = select(EmergencyEvent).where(EmergencyEvent.user_id == me.id)
    return {"items": [event_out(e) for e in db.scalars(q.order_by(EmergencyEvent.created_at.desc()).limit(limit).offset(offset))], "total": db.scalar(select(func.count()).select_from(q.subquery()))}


@router.post("/emergency/events/{event_id}/acknowledge")
def acknowledge(event_id: uuid.UUID, me: Me, db: DB):
    """Kontak menekan 'Saya tangani'."""
    e = db.scalar(select(EmergencyEvent).where(EmergencyEvent.id == event_id).with_for_update())
    c = _contact(db, e, me) if e else None
    if not c:
        fail(404, "Kejadian tidak ditemukan.", "not_found")
    for d in e.deliveries:
        if d.contact_id == c.id and d.channel == "app":
            sos.mark_delivered(db, d)
    if e.status in sos.WAITING:
        e.status, e.responder, e.acknowledged_at, e.next_check_at = "acknowledged", me.name, now(), None
        c.verified_at = now()
        notify(db, e.user_id, "sos_status", f"{me.name} menanggapi", f"{me.name} menekan “Saya tangani”.", {"event_id": str(e.id)})
        sos.follow_up(db, e, f"{me.name} sudah menanggapi.", skip=me.id)
        audit(db, "sos.acknowledged", me.id, e.user_id, event=str(e.id))
        sos.changed(db, e)
    db.commit()
    return one(event_id, me, db)


@router.get("/safety/events", tags=["Keselamatan"])
def safety_events(me: Me, db: DB, limit: int = Query(20, ge=1, le=100)):
    rows = db.scalars(select(SafetyEvent).where(SafetyEvent.user_id == me.id).order_by(SafetyEvent.created_at.desc()).limit(limit))
    return [{"id": s.id, "signal": s.signal, "status": s.status, "resolution": s.resolution, "ask_until": s.ask_until, "created_at": s.created_at} for s in rows]


@router.post("/safety/events/{event_id}/respond", tags=["Keselamatan"], dependencies=[limit("safety", 30)])
def respond(event_id: uuid.UUID, body: Answer, me: Me, db: DB):
    """Jawaban pengguna, atau hasil pemeriksaan keluarga yang diberi izin."""
    e = db.scalar(select(SafetyEvent).where(SafetyEvent.id == event_id).with_for_update())
    if not e or (e.user_id != me.id and not has_consent(db, e.user_id, "safety.view", me.id)):
        fail(404, "Kejadian tidak ditemukan.", "not_found")
    if e.status != "unverified":
        fail(409, "Kejadian ini sudah selesai diperiksa.")
    event = None
    if body.answer == "ok":
        e.status, e.resolution = "confirmed", f"Dipastikan aman oleh {me.name}"
    else:
        event = safety.escalate(db, e, "safety")
        e.resolution = f"Bantuan diminta oleh {me.name}"
    audit(db, "safety.resolved", me.id, e.user_id, answer=body.answer, event=str(e.id))
    db.commit()
    return {"status": e.status, "emergency_id": event.id if event else None}

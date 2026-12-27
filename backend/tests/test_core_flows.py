import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select, text

from app.core.config import get_settings
from app.core.security import now
from app.models import EmergencyEvent, Notification, ReminderLog, SafetyEvent
from app.services import channels, emergency, reminders, safety, worker


def daily(p, title="Minum obat", at=None, **kw):
    at = at or (now() + timedelta(hours=7)).strftime("%H:%M")  # WIB
    r = p.post("/reminders", {"title": title, "kind": "medication", "start_date": "2026-01-01", "at_time": at, "recurrence": "daily"} | kw)
    assert r.status_code == 201, r.text
    return r.json()


def test_reminder_crud_and_isolation(make):
    a, b = make(), make(name="Pak Budi")
    r = daily(a, instructions="1 tablet sesudah makan")
    assert a.get("/reminders").json()["total"] == 1
    assert a.patch(f"/reminders/{r['id']}", {"title": "Obat pagi"}).json()["title"] == "Obat pagi"
    assert b.patch(f"/reminders/{r['id']}", {"title": "x"}).status_code == 404
    assert b.delete(f"/reminders/{r['id']}").status_code == 404
    assert a.delete(f"/reminders/{r['id']}").status_code == 204
    assert a.get("/reminders").json()["total"] == 0


def test_weekly_needs_days(make):
    r = make().post("/reminders", {"title": "Senam", "kind": "activity", "start_date": "2026-01-01", "at_time": "07:00", "recurrence": "weekly"})
    assert r.status_code == 422


def test_due_confirm_is_idempotent(make, db):
    sri = make()
    daily(sri)
    reminders.tick(db)
    reminders.tick(db)
    db.commit()
    assert len(db.scalars(select(Notification)).all()) == 1
    item = sri.get("/reminders/today").json()[0]
    for _ in range(2):
        assert sri.post(f"/reminders/{item['reminder_id']}/confirm", {"due_at": item["due_at"], "status": "done"}).json()["status"] == "done"
    assert len(db.scalars(select(ReminderLog)).all()) == 1
    assert sri.post(f"/reminders/{item['reminder_id']}/confirm", {"due_at": "2026-01-02T00:03:00Z", "status": "done"}).status_code == 422


def test_unconfirmed_tells_family_only_with_consent(family, db):
    sri, rani = family
    daily(sri, notify_family=True)
    reminders.tick(db)
    db.commit()
    reminders.tick(db, now() + timedelta(minutes=40))
    db.commit()
    assert rani.get("/notifications").json()["total"] == 0
    db.execute(text("UPDATE reminder_logs SET status='pending'"))
    db.commit()
    sri.consent("reminders.log", rani.id)
    reminders.tick(db, now() + timedelta(minutes=40))
    db.commit()
    body = rani.get("/notifications").json()["items"][0]["body"]
    assert "belum dikonfirmasi" in body and "obat" not in body.lower()


def test_snooze_repeats(make, db):
    sri = make()
    daily(sri)
    reminders.tick(db)
    db.commit()
    i = sri.get("/reminders/today").json()[0]
    sri.post(f"/reminders/{i['reminder_id']}/confirm", {"due_at": i["due_at"], "status": "snoozed"})
    reminders.tick(db, now() + timedelta(minutes=11))
    db.commit()
    assert sri.get("/notifications").json()["total"] == 2


def test_proposal_stays_draft_until_approved(family):
    sri, rani = family
    body = {"title": "Obat malam", "kind": "medication", "start_date": "2026-01-01", "at_time": "20:00", "recurrence": "daily", "for_user": sri.id}
    assert rani.post("/reminders", body).status_code == 404
    sri.consent("reminders.propose", rani.id)
    r = rani.post("/reminders", body).json()
    assert r["status"] == "draft"
    assert sri.get("/reminders/today").json() == []
    assert rani.patch(f"/reminders/{r['id']}", {"status": "active"}).status_code == 404
    assert sri.patch(f"/reminders/{r['id']}", {"status": "active"}).json()["status"] == "active"


def test_consent_revoked_blocks_next_request(family):
    sri, rani = family
    daily(sri)
    assert rani.get("/family/overview").json()["people"][0]["agenda"] is None
    sri.consent("reminders.view", rani.id)
    assert len(rani.get("/family/overview").json()["people"][0]["agenda"]) == 1
    assert rani.get(f"/reminders/history?user_id={sri.id}").status_code == 404
    sri.consent("reminders.view", rani.id, granted=False)
    assert rani.get("/family/overview").json()["people"][0]["agenda"] is None


def test_caregiver_access_ends(make, db):
    sri, joko = make(), make("caregiver", "Pak Joko")
    t = sri.post("/family/invite", {"role": "caregiver", "ends_on": "2099-01-01"}).json()["token"]
    joko.post("/family/accept", {"token": t})
    sri.consent("reminders.view", joko.id)
    assert joko.get("/family/overview").json()["people"][0]["agenda"] == []
    db.execute(text("UPDATE caregiver_assignments SET ends_on='2020-01-01'"))
    db.commit()
    assert joko.get("/family/overview").json()["people"] == []


def test_outsider_and_removed_member(family, make):
    sri, rani = family
    assert make("family", "Orang Lain").get(f"/reminders/history?user_id={sri.id}").status_code == 404
    sri.consent("reminders.view", rani.id)
    assert sri.delete(f"/family/members/{rani.id}").status_code == 204
    assert rani.get("/family/overview").json()["people"] == []


# --- SOS -------------------------------------------------------------------
def contact(p, **kw):
    r = p.post("/emergency/contacts", {"name": "Rani", "phone": "+628111111111"} | kw)
    assert r.status_code == 201, r.text
    return r.json()


def sos(p, **kw):
    return p.post("/emergency/trigger", {"idempotency_key": uuid.uuid4().hex} | kw)


def run(db, seconds=0):
    db.execute(text(f"UPDATE emergency_events SET send_at = send_at - interval '{seconds} s', next_check_at = next_check_at - interval '{seconds} s'"))
    db.commit()
    db.expire_all()
    emergency.tick(db)
    db.commit()


def test_sos_needs_contact(make):
    r = sos(make())
    assert r.status_code == 409 and r.json()["error"]["code"] == "no_contacts"


def test_sos_delivered_only_after_proof(family, db):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    e = sos(sri).json()
    assert e["status"] == "countdown"
    run(db)
    assert rani.get("/notifications").json()["total"] == 0  # hitung mundur belum habis
    run(db, 6)
    e = sri.get(f"/emergency/events/{e['id']}").json()
    assert e["status"] == "unconfirmed" and e["contacts"][0]["status"] == "accepted"
    n = rani.get("/notifications").json()["items"][0]
    rani.post(f"/notifications/{n['id']}/received")
    assert sri.get(f"/emergency/events/{e['id']}").json()["status"] == "delivered"
    assert rani.post(f"/emergency/events/{e['id']}/acknowledge").json()["status"] == "acknowledged"
    out = sri.get(f"/emergency/events/{e['id']}").json()
    assert out["responder"] == "Rani"
    assert sri.get("/emergency/contacts").json()[0]["verified"] is True
    assert sri.post(f"/emergency/events/{e['id']}/close").json()["status"] == "closed"


def test_sos_without_any_channel_says_failed(make, db):
    sri = make()
    contact(sri)
    e = sos(sri).json()
    run(db, 6)
    e = sri.get(f"/emergency/events/{e['id']}").json()
    assert e["status"] == "failed" and e["contacts"][0]["error"] == "SMS belum dikonfigurasi"


def test_sos_cancel_sends_nothing(family, db):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    e = sos(sri).json()
    assert sri.post(f"/emergency/events/{e['id']}/cancel").json()["status"] == "cancelled"
    run(db, 10)
    assert rani.get("/notifications").json()["total"] == 0
    assert db.scalar(text("SELECT count(*) FROM audit_logs WHERE action='sos.cancelled'")) == 1


def test_sos_cancel_after_sending_informs_contacts(family, db):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    e = sos(sri).json()
    sri.post(f"/emergency/events/{e['id']}/send-now")
    sri.post(f"/emergency/events/{e['id']}/cancel")
    assert "tidak perlu bantuan" in rani.get("/notifications").json()["items"][0]["body"]


def test_sos_repeat_press_is_one_event(family, db):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    ids = {sos(sri).json()["id"] for _ in range(4)}
    assert len(ids) == 1
    run(db, 6)
    run(db)
    assert rani.get("/notifications").json()["total"] == 1


def test_sos_escalates_then_stops(family, db):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    e = sos(sri).json()
    run(db, 6)
    for _ in range(5):
        run(db, 61)
    assert rani.get("/notifications").json()["total"] == get_settings().sos_max_level
    assert sri.get(f"/emergency/events/{e['id']}").json()["escalation_done"] is True
    assert sri.get("/notifications").json()["items"][0]["title"] == "Belum ada yang menanggapi"


def test_location_needs_both_consents(family, db):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    loc = {"lat": -7.79, "lng": 110.36, "at": now().isoformat()}
    e = sos(sri, location=loc).json()
    assert e["location"] is None
    sri.post(f"/emergency/events/{e['id']}/cancel")
    sri.consent("location")
    e = sos(sri, location=loc).json()
    assert e["location"]["lat"] == -7.79
    sri.post(f"/emergency/events/{e['id']}/send-now")
    assert "maps" not in rani.get("/notifications").json()["items"][0]["body"]
    assert rani.get(f"/emergency/events/{e['id']}").json()["location"] is None
    sri.consent("location.sos", rani.id)
    assert rani.get(f"/emergency/events/{e['id']}").json()["location"]["lng"] == 110.36


def test_drill_is_labelled_and_real_sos_wins(family):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    d = sos(sri, drill=True).json()
    sri.post(f"/emergency/events/{d['id']}/send-now")
    n = rani.get("/notifications").json()["items"][0]
    assert n["title"].startswith("LATIHAN") and "INI LATIHAN" in n["body"]
    real = sos(sri).json()
    assert real["id"] != d["id"] and real["is_drill"] is False


def test_stranger_cannot_see_or_acknowledge(family, make):
    sri, rani = family
    contact(sri, linked_user_id=rani.id)
    e = sos(sri).json()
    x = make("family", "Orang Lain")
    assert x.get(f"/emergency/events/{e['id']}").status_code == 404
    assert x.post(f"/emergency/events/{e['id']}/acknowledge").status_code == 404
    assert x.post("/emergency/contacts", {"name": "Sri", "phone": "+628111111111", "linked_user_id": sri.id}).status_code == 404


def test_sms_accepted_is_not_delivered(make, db, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "twilio_account_sid", "AC1")
    monkeypatch.setattr(s, "twilio_auth_token", "rahasia")
    monkeypatch.setattr(s, "twilio_from", "+1")
    monkeypatch.setattr(channels, "send_sms", lambda to, body: "SM1")
    sri = make()
    contact(sri)
    e = sos(sri).json()
    sri.post(f"/emergency/events/{e['id']}/send-now")
    assert sri.get(f"/emergency/events/{e['id']}").json()["status"] == "unconfirmed"
    form = {"MessageSid": "SM1", "MessageStatus": "delivered"}
    assert sri.c.post("/api/v1/webhooks/twilio", data=form, headers={"X-Twilio-Signature": "palsu"}).status_code == 403
    import base64
    import hashlib
    import hmac
    sig = base64.b64encode(hmac.new(b"rahasia", (s.public_api_url + "/api/v1/webhooks/twilioMessageSidSM1MessageStatusdelivered").encode(), hashlib.sha1).digest()).decode()
    assert sri.c.post("/api/v1/webhooks/twilio", data=form, headers={"X-Twilio-Signature": sig}).status_code == 200
    assert sri.get(f"/emergency/events/{e['id']}").json()["status"] == "delivered"


# --- Sensor ----------------------------------------------------------------
def sensor(p):
    d = p.post("/devices", {"name": "Gelang", "kind": "sensor"}).json()
    return d["id"], {"X-Device-Key": d["device_key"]}


def test_impact_is_unverified_then_family_asked(family, db):
    sri, rani = family
    did, key = sensor(sri)
    assert sri.c.post(f"/api/v1/devices/{did}/signals", json={"signal": "impact"}, headers={"X-Device-Key": "salah"}).status_code == 401
    sri.c.post(f"/api/v1/devices/{did}/signals", json={"signal": "impact", "battery": 80}, headers=key)
    e = db.scalar(select(SafetyEvent))
    assert e.status == "unverified"
    text_ = sri.get("/notifications").json()["items"][0]["body"]
    assert "belum bisa memastikan" in text_ and "jatuh" not in text_
    sri.consent("safety.view", rani.id)
    db.execute(text("UPDATE safety_events SET ask_until = now() - interval '1 s'"))
    db.commit()
    safety.tick(db)
    db.commit()
    assert rani.get("/notifications").json()["total"] == 1
    assert db.scalar(select(EmergencyEvent)) is None  # tidak otomatis menjadi darurat
    contact(sri, linked_user_id=rani.id)
    r = rani.post(f"/safety/events/{e.id}/respond", {"answer": "help"}).json()
    assert r["status"] == "emergency" and r["emergency_id"]


def test_signal_permission_off(make):
    sri = make()
    did, key = sensor(sri)
    sri.put(f"/devices/{did}/permissions", {"permission": "signals", "granted": False})
    assert sri.c.post(f"/api/v1/devices/{did}/signals", json={"signal": "impact"}, headers=key).status_code == 403


@pytest.mark.parametrize("answer,status", [("ok", "confirmed"), ("help", "emergency")])
def test_user_answers(make, db, answer, status):
    sri = make()
    did, key = sensor(sri)
    sid = sri.c.post(f"/api/v1/devices/{did}/signals", json={"signal": "impact"}, headers=key).json()["safety_event"]
    assert sri.post(f"/safety/events/{sid}/respond", {"answer": answer}).json()["status"] == status


def test_retention_removes_old_data(make, db):
    sri = make()
    sri.post("/assistant/message", {"text": "halo"})
    db.execute(text("UPDATE agent_messages SET created_at = now() - interval '31 days'"))
    db.commit()
    worker.retention(db)
    db.commit()
    assert db.scalar(text("SELECT count(*) FROM agent_messages")) == 0


def test_check_in(family):
    sri, rani = family
    assert rani.post("/family/check-in", {"user_id": sri.id}).status_code == 200
    n = sri.get("/notifications").json()["items"][0]
    assert n["kind"] == "checkin"
    sri.post("/family/check-in/reply", {"user_id": n["data"]["from"]})
    assert rani.get("/notifications").json()["items"][0]["body"] == "Saya baik."

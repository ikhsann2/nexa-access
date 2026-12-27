import asyncio
import base64
import hashlib
import hmac
import json
from pathlib import Path

from fastapi import APIRouter, Request, WebSocket, WebSocketDisconnect
from pydantic import EmailStr, Field
from sqlalchemy import select, text

from ..core.config import ROOT, get_settings
from ..core.db import SessionLocal
from ..models import EmergencyDelivery, EmergencyEvent, SupportMessage
from ..services.emergency import changed, mark_delivered, refresh
from ..services.realtime import hub
from ..services.worker import pump
from .deps import DB, In, fail, limit, user_from_token

router = APIRouter(tags=["Umum"])


class ContactForm(In):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    message: str = Field(min_length=10, max_length=2000)


@router.get("/health")
def health(db: DB):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


@router.post("/jobs/run", include_in_schema=False, dependencies=[limit("jobs", 6)])
def jobs():
    """Dipanggil berkala dari luar saat tidak ada pengguna aktif. Hanya mengerjakan yang memang jatuh tempo."""
    pump.run(["sos", "reminders", "safety"])
    return {"status": "ok"}


@router.get("/pricing")
def pricing():
    """Dibaca dari config/pricing.json agar harga dapat diubah tanpa mengubah kode."""
    return json.loads((ROOT / "backend" / "config" / "pricing.json" if (ROOT / "backend" / "config").exists() else Path("config/pricing.json")).read_text(encoding="utf-8"))


@router.post("/support", status_code=201, dependencies=[limit("support", 3, 600)])
def support(body: ContactForm, db: DB):
    db.add(SupportMessage(**body.model_dump()))
    db.commit()
    return {"message": "Pesan Anda sudah tersimpan."}


@router.post("/webhooks/twilio", include_in_schema=False)
async def twilio(request: Request, db: DB):
    """Laporan pengiriman SMS. Tanda tangan diperiksa agar status 'terkirim' tidak dapat dipalsukan."""
    s, form = get_settings(), await request.form()
    payload = f"{s.public_api_url}/api/v1/webhooks/twilio" + "".join(k + str(form[k]) for k in sorted(form))
    expected = base64.b64encode(hmac.new(s.twilio_auth_token.encode(), payload.encode(), hashlib.sha1).digest()).decode()
    if not s.twilio_auth_token or not hmac.compare_digest(expected, request.headers.get("x-twilio-signature", "")):
        fail(403, "Tanda tangan tidak sah.", "forbidden")
    d = db.scalar(select(EmergencyDelivery).where(EmergencyDelivery.provider_ref == str(form.get("MessageSid"))))
    if d and form.get("MessageStatus") == "delivered":
        mark_delivered(db, d)
    elif d and form.get("MessageStatus") in ("failed", "undelivered") and d.status != "delivered":
        d.status, d.error = "failed", "SMS tidak sampai"
        e = db.get(EmergencyEvent, d.event_id)
        refresh(e)
        changed(db, e)
    db.commit()
    return {}


@router.websocket("/ws")
async def ws(socket: WebSocket):
    """Pesan pertama harus berisi access token, sehingga token tidak tercatat di URL."""
    await socket.accept()
    user_id = None
    try:
        raw = await asyncio.wait_for(socket.receive_text(), 10)
        with SessionLocal() as db:
            found = user_from_token(db, raw)
        if not found:
            await socket.close(4401)
            return
        user_id = found[0].id
        hub.add(user_id, socket)
        await socket.send_text('{"event":"ready"}')
        while True:
            await socket.receive_text()
    except (WebSocketDisconnect, TimeoutError, RuntimeError):
        pass
    finally:
        if user_id:
            hub.remove(user_id, socket)

"""Adapter ke layanan pengiriman resmi. Tiap fungsi melaporkan apa yang benar-benar dikatakan penyedia."""
import smtplib
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage

import httpx
from sqlalchemy import select

from ..core.config import get_settings
from ..core.db import SessionLocal
from ..models import Device

pool = ThreadPoolExecutor(4, thread_name_prefix="kirim")


class ChannelError(Exception):
    pass


def send_sms(to: str, body: str) -> str:
    """Mengembalikan nomor referensi. 'accepted' bukan berarti sampai, buktinya datang lewat webhook."""
    s = get_settings()
    if not s.sms_ready:
        raise ChannelError("SMS belum dikonfigurasi")
    data = {"To": to, "From": s.twilio_from, "Body": body}
    if s.public_api_url.startswith("https://"):
        data["StatusCallback"] = f"{s.public_api_url}/api/v1/webhooks/twilio"
    try:
        r = httpx.post(f"https://api.twilio.com/2010-04-01/Accounts/{s.twilio_account_sid}/Messages.json",
                       data=data, auth=(s.twilio_account_sid, s.twilio_auth_token), timeout=10)
    except httpx.HTTPError as e:
        raise ChannelError(f"SMS gagal: {type(e).__name__}") from e
    if r.status_code >= 400:
        raise ChannelError(f"SMS ditolak penyedia ({r.status_code})")
    return r.json()["sid"]


def send_email(to: str, subject: str, body: str) -> None:
    s = get_settings()
    if not s.email_ready:
        raise ChannelError("Email belum dikonfigurasi")
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.smtp_from, to, subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=10) as smtp:
            smtp.starttls()
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException) as e:
        raise ChannelError(f"Email gagal: {type(e).__name__}") from e


def push_to_devices(user_id, title: str, body: str, data: dict) -> None:
    if get_settings().expo_push and get_settings().environment != "test":
        pool.submit(_push, user_id, title, body, data)


def _push(user_id, title, body, data):
    from .common import record_error
    with SessionLocal() as db:
        tokens = db.scalars(select(Device.push_token).where(Device.user_id == user_id, Device.push_token.is_not(None), Device.revoked_at.is_(None))).all()
    if not tokens:
        return
    urgent = data.get("kind") == "sos"
    # Isi pengingat tidak dikirim lewat pihak ketiga, kecuali SOS yang harus langsung terbaca.
    text = body if urgent else "Buka NEXA ACCESS untuk melihatnya."
    try:
        r = httpx.post("https://exp.host/--/api/v2/push/send", timeout=10, json=[
            {"to": t, "title": title if urgent else "NEXA ACCESS", "body": text, "data": data, "priority": "high",
             "sound": "default", "channelId": "sos" if urgent else "default"} for t in tokens])
        r.raise_for_status()
    except httpx.HTTPError as e:
        record_error("expo_push", e)

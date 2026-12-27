"""Daftar alat. LLM hanya dapat memilih dari daftar ini, dan setiap argumen divalidasi."""
import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.security import now
from ..models import EmergencyContact, EmergencyEvent, Reminder, User
from ..services import channels
from ..services.common import audit, notify, zone
from ..services.reminders import agenda, day_range, set_status

KIND = {"activity": "kegiatan", "medication": "obat", "water": "minum air", "appointment": "jadwal kontrol"}
DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Empty(Args):
    pass


class NewReminder(Args):
    title: str = Field(min_length=1, max_length=120, description="Isi pengingat, memakai kata-kata pengguna")
    kind: Literal["activity", "medication", "water", "appointment"] = "activity"
    at_time: time = Field(description="Jam, format HH:MM")
    start_date: date | None = Field(None, description="Tanggal mulai YYYY-MM-DD. Kosongkan untuk jadwal terdekat")
    recurrence: Literal["once", "daily", "weekly"] = "once"
    weekdays: list[int] = Field(default_factory=list, max_length=7, description="Hanya untuk weekly. 0 = Senin sampai 6 = Minggu")


class Done(Args):
    title: str = Field(min_length=1, max_length=120, description="Pengingat yang sudah dilakukan")


class Contact(Args):
    contact_name: str = Field(min_length=1, max_length=100)
    message: str = Field(min_length=1, max_length=300)


class Page(Args):
    page: Literal["beranda", "asisten", "aktivitas", "keluarga", "pengaturan", "kamera", "darurat"]


class Display(Args):
    font: Literal["bigger", "smaller"] | None = None
    high_contrast: bool | None = None
    speech: Literal["slower", "faster"] | None = None


@dataclass
class Ctx:
    db: Session
    user: User


@dataclass
class Outcome:
    text: str  # ditampilkan ke pengguna dan dikembalikan ke LLM sebagai data
    client: dict | None = None  # tindakan di layar pengguna
    ok: bool = True


@dataclass
class Tool:
    name: str
    agent: str
    risk: str  # low | medium | high
    description: str
    args: type[Args]
    run: Callable[[Ctx, Args], Outcome]
    describe: Callable[[Ctx, Args], str] = lambda c, a: ""

    @property
    def spec(self) -> dict:
        return {"name": self.name, "description": self.description, "schema": self.args.model_json_schema()}


def clock(value: time | datetime) -> str:
    return value.strftime("%H.%M")


def today(c: Ctx, _: Empty) -> Outcome:
    tz = zone(c.user.profile.timezone)
    start, end = day_range(c.user.profile.timezone)
    items = agenda(c.db, c.user, start, end)
    if not items:
        return Outcome("Belum ada pengingat untuk hari ini. Mau saya buatkan?")
    label = {"done": "sudah", "skipped": "dilewati", "snoozed": "ditunda", "unconfirmed": "belum dikonfirmasi"}
    parts = []
    for i in items:
        state = label.get(i["status"]) or ("berikutnya" if i["due_at"] > now() else "belum dikonfirmasi")
        parts.append(f"{clock(i['due_at'].astimezone(tz))} {i['title']} ({state})")
    return Outcome("Pengingat hari ini: " + "; ".join(parts) + ".")


def _start(c: Ctx, a: NewReminder) -> date:
    local = now().astimezone(zone(c.user.profile.timezone))
    if a.start_date:
        return a.start_date
    return local.date() if a.recurrence == "weekly" or a.at_time > local.time() else local.date() + timedelta(days=1)


def describe_reminder(c: Ctx, a: NewReminder) -> str:
    when = {"once": _start(c, a).strftime("%d-%m-%Y"), "daily": "setiap hari",
            "weekly": "setiap " + ", ".join(DAYS[d] for d in a.weekdays if 0 <= d < 7)}[a.recurrence]
    return f"Buat pengingat {KIND[a.kind]}: “{a.title}”, {when} pukul {clock(a.at_time)}."


def create(c: Ctx, a: NewReminder) -> Outcome:
    if a.recurrence == "weekly" and not all(0 <= d < 7 for d in a.weekdays or [9]):
        return Outcome("Harinya belum jelas. Pengingat tidak dibuat.", ok=False)
    r = Reminder(user_id=c.user.id, created_by=c.user.id, title=a.title, kind=a.kind, start_date=_start(c, a), at_time=a.at_time.replace(tzinfo=None),
                 recurrence=a.recurrence, weekdays=a.weekdays, timezone=c.user.profile.timezone, status="active")
    c.db.add(r)
    c.db.flush()
    saved = c.db.scalar(select(Reminder.id).where(Reminder.id == r.id))  # VERIFY
    return Outcome(f"Pengingat “{a.title}” pukul {clock(a.at_time)} sudah disimpan." if saved else "Pengingat gagal disimpan.", ok=bool(saved))


def _match_due(c: Ctx, title: str) -> dict | None:
    start, _ = day_range(c.user.profile.timezone)
    words = set(title.lower().split())
    items = [i for i in agenda(c.db, c.user, start, now() + timedelta(minutes=60)) if i["status"] in ("pending", "snoozed", "unconfirmed")]
    scored = sorted(((len(words & set(f"{i['title']} {KIND[i['kind']]}".lower().split())), i) for i in items), key=lambda x: -x[0])
    return scored[0][1] if scored and scored[0][0] else None


def describe_done(c: Ctx, a: Done) -> str:
    i = _match_due(c, a.title)
    return f"Tandai “{i['title']}” pukul {clock(i['due_at'].astimezone(zone(c.user.profile.timezone)))} sebagai sudah." if i else ""


def done(c: Ctx, a: Done) -> Outcome:
    i = _match_due(c, a.title)
    if not i:
        return Outcome("Saya tidak menemukan pengingat itu untuk hari ini.", ok=False)
    set_status(c.db, c.db.get(Reminder, i["reminder_id"]), i["due_at"], "done")
    return Outcome(f"“{i['title']}” ditandai sudah.")


def contacts(c: Ctx, _: Empty) -> Outcome:
    rows = c.db.scalars(select(EmergencyContact).where(EmergencyContact.user_id == c.user.id).order_by(EmergencyContact.priority)).all()
    return Outcome("Kontak Anda: " + ", ".join(f"{x.name}{f' ({x.relation})' if x.relation else ''}" for x in rows) + "." if rows else "Belum ada kontak.")


def _find(c: Ctx, name: str) -> EmergencyContact | None:
    rows = c.db.scalars(select(EmergencyContact).where(EmergencyContact.user_id == c.user.id).order_by(EmergencyContact.priority)).all()
    n = name.lower()
    return next((x for x in rows if n in x.name.lower() or x.name.lower() in n or (x.relation and x.relation.lower() in n)), None)


def describe_contact(c: Ctx, a: Contact) -> str:
    x = _find(c, a.contact_name)
    return f"Kirim pesan ke {x.name}: “{a.message}”" if x else ""


def contact(c: Ctx, a: Contact) -> Outcome:
    x = _find(c, a.contact_name)
    if not x:
        return Outcome(f"Kontak “{a.contact_name}” tidak ditemukan.", ok=False)
    call = {"type": "call", "name": x.name, "phone": x.phone}
    if x.linked_user_id:
        notify(c.db, x.linked_user_id, "message", f"Pesan dari {c.user.name}", a.message, {"user_id": str(c.user.id)})
        return Outcome(f"Pesan untuk {x.name} sudah masuk ke aplikasinya. Saya belum tahu apakah sudah dibaca.", call)
    try:
        channels.send_sms(x.phone, f"Pesan dari {c.user.name} lewat NEXA ACCESS: {a.message}")
        return Outcome(f"SMS untuk {x.name} diterima penyedia, tetapi belum ada bukti sampai.", call)
    except channels.ChannelError:
        return Outcome(f"Pesan ke {x.name} tidak terkirim. Anda bisa menelepon langsung.", call, ok=False)


def navigate(c: Ctx, a: Page) -> Outcome:
    return Outcome(f"Membuka {a.page}.", {"type": "navigate", "to": a.page})


def display(c: Ctx, a: Display) -> Outcome:
    p, said = c.user.prefs, []
    if a.font:
        p.font_scale = min(2.0, max(1.0, round(p.font_scale + (0.2 if a.font == "bigger" else -0.2), 1)))
        said.append(f"huruf menjadi {round(p.font_scale * 100)} persen")
    if a.high_contrast is not None:
        p.high_contrast = a.high_contrast
        said.append("kontras tinggi " + ("menyala" if a.high_contrast else "mati"))
    if a.speech:
        p.speech_rate = min(1.6, max(0.5, round(p.speech_rate + (0.15 if a.speech == "faster" else -0.15), 2)))
        said.append("suara lebih " + ("cepat" if a.speech == "faster" else "lambat"))
    return Outcome("Baik, " + ", ".join(said) + "." if said else "Tidak ada yang diubah.", {"type": "refresh_preferences"})


def sos_status(c: Ctx, _: Empty) -> Outcome:
    e = c.db.scalar(select(EmergencyEvent).where(EmergencyEvent.user_id == c.user.id).order_by(EmergencyEvent.created_at.desc()))
    if not e:
        return Outcome("Belum pernah ada SOS.")
    text = {"countdown": "belum dikirim", "sending": "sedang dikirim", "delivered": "sampai ke minimal satu kontak", "unconfirmed": "belum pasti sampai",
            "failed": "gagal terkirim", "acknowledged": f"ditanggapi {e.responder}", "closed": "sudah selesai", "cancelled": "dibatalkan"}[e.status]
    return Outcome(f"SOS terakhir {text}.")


ALL = [
    Tool("get_today", "reminder", "low", "Mengambil semua pengingat hari ini. Wajib dipakai sebelum menjawab apa pun tentang jadwal.", Empty, today),
    Tool("create_reminder", "reminder", "medium", "Mengusulkan pengingat baru. Pengguna akan menyetujuinya dulu.", NewReminder, create, describe_reminder),
    Tool("mark_done", "reminder", "medium", "Menandai pengingat hari ini sebagai sudah dilakukan.", Done, done, describe_done),
    Tool("list_contacts", "family", "low", "Melihat nama kontak pengguna.", Empty, contacts),
    Tool("send_message", "family", "high", "Mengusulkan pesan ke salah satu kontak pengguna.", Contact, contact, describe_contact),
    Tool("open_page", "accessibility", "low", "Membuka halaman aplikasi.", Page, navigate),
    Tool("change_display", "accessibility", "low", "Mengubah ukuran huruf, kontras, atau kecepatan suara.", Display, display),
    Tool("sos_status", "emergency", "low", "Melihat status SOS terakhir.", Empty, sos_status),
]
TOOLS = {t.name: t for t in ALL}
AGENTS = {
    "assistant": ("Personal Assistant", "Memahami ucapan dan menyusun jawaban"),
    "vision": ("Vision", "Membaca tulisan dan menjelaskan gambar"),
    "accessibility": ("Accessibility", "Navigasi suara dan tampilan yang mudah dipakai"),
    "reminder": ("Reminder", "Pengingat yang sudah disetujui pengguna"),
    "safety": ("Safety Monitoring", "Sinyal sensor dan tidak ada aktivitas"),
    "emergency": ("Emergency", "Pengiriman SOS dan eskalasi"),
    "family": ("Family Coordination", "Pesan dan kabar kepada keluarga"),
    "supervisor": ("Supervisor", "Memeriksa izin, risiko, dan batas setiap tindakan"),
}
ALWAYS_ON = {"supervisor", "emergency"}


def audit_action(db, user, action):
    audit(db, f"agent.{action.status}", None, user.id, agent=action.agent, tool=action.tool, risk=action.risk, action_id=str(action.id))


def dump(args: Args) -> str:
    return json.dumps(args.model_dump(mode="json"), ensure_ascii=False)

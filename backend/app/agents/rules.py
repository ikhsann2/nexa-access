"""Mode tanpa LLM. Mengenali perintah tertentu dengan aturan, lalu memakai alat yang sama dan data yang sama.

Mode ini bukan AI percakapan, dan antarmuka selalu memberi tahu pengguna saat mode ini dipakai.
"""
import re
from datetime import timedelta

from ..core.security import now
from ..services.common import zone
from .llm import Call

HOUR = re.compile(r"\b(?:jam|pukul)\s+(\d{1,2})(?:[.:](\d{2}))?(\s+(?:lewat\s+)?(\d{1,2})\s+menit)?\s*(pagi|siang|sore|malam)?", re.I)
HALF = re.compile(r"\b(?:jam|pukul)\s+setengah\s+(\w+)\s*(pagi|siang|sore|malam)?", re.I)
LATER = re.compile(r"\b(\d{1,3})\s+(menit|jam)\s+lagi", re.I)
WORDS = {w: i for i, w in enumerate("nol satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas".split())} | {"duabelas": 12}
DAYS = {"senin": 0, "selasa": 1, "rabu": 2, "kamis": 3, "jumat": 4, "sabtu": 5, "minggu": 6}
PAGES = {"beranda": "beranda", "asisten": "asisten", "aktivitas": "aktivitas", "pengingat": "aktivitas", "jadwal": "aktivitas", "keluarga": "keluarga",
         "pengaturan": "pengaturan", "kamera": "kamera", "darurat": "darurat"}
HELP = ("Saat ini saya berjalan tanpa layanan AI percakapan, jadi hanya mengerti perintah tertentu. Coba katakan: "
        "“Apa jadwal saya hari ini?”, “Ingatkan saya minum obat setiap hari jam 8 pagi”, atau “Kabari Rani saya baik-baik saja”.")


def _numbers(text: str) -> str:
    text = re.sub(r"\bdua\s+belas\b", "12", text, flags=re.I)
    return re.sub(r"\b(jam|pukul)\s+(" + "|".join(WORDS) + r")\b", lambda m: f"{m[1]} {WORDS[m[2].lower()]}", text, flags=re.I)


def _time(text: str):
    if m := HALF.search(text):
        base = WORDS.get(m[1].lower(), int(m[1]) if m[1].isdigit() else None)
        if base is None:
            return None, ""
        hour, minute, part, span = base - 1, 30, m[2], m[0]
    elif m := HOUR.search(text):
        hour, minute, part, span = int(m[1]), int(m[2] or m[4] or 0), m[5], m[0]
    else:
        return None, ""
    part = (part or "").lower()
    if part in ("sore", "malam") and hour < 12 or part == "siang" and hour < 10:
        hour += 12
    if part in ("pagi", "malam") and hour == 12:
        hour = 0
    return (f"{hour:02d}:{minute:02d}", span) if hour < 24 and minute < 60 else (None, span)


def _reminder(text: str, tz: str) -> dict | None:
    local = now().astimezone(zone(tz))
    args: dict = {"recurrence": "once"}
    if m := LATER.search(text):
        at = local + timedelta(**{"minutes" if m[2].lower() == "menit" else "hours": int(m[1])})
        args |= {"at_time": at.strftime("%H:%M"), "start_date": at.date().isoformat()}
        span = m[0]
    else:
        at, span = _time(text)
        if not at:
            return None
        args["at_time"] = at
    rest = text.replace(span, " ")
    days = [d for d in DAYS if re.search(rf"\b{d}\b", rest, re.I)]
    if re.search(r"\b(setiap|tiap)\s+(hari\b(?!\s+(senin|selasa|rabu|kamis|jumat|sabtu|minggu))|pagi|siang|sore|malam)", rest, re.I):
        args["recurrence"] = "daily"
    elif days and re.search(r"\b(setiap|tiap)\b", rest, re.I):
        args |= {"recurrence": "weekly", "weekdays": sorted(DAYS[d] for d in days)}
    elif days:
        ahead = (DAYS[days[0]] - local.weekday()) % 7 or 7
        args["start_date"] = (local.date() + timedelta(days=ahead)).isoformat()
    for word, add in (("besok lusa", 2), ("lusa", 2), ("besok", 1)):
        if re.search(rf"\b{word}\b", rest, re.I):
            args["start_date"] = (local.date() + timedelta(days=add)).isoformat()
            break
    title = re.sub(r"^.*?\b(ingatkan|diingatkan|pengingat|ingetin)\b\s*(saya|aku)?\s*(untuk|buat|agar|supaya|ke(?=\s))?\s*", "", rest, flags=re.I)
    title = re.sub(r"\b(setiap|tiap)\s+(hari|pagi|siang|sore|malam)\b|\b(setiap|tiap)\b|\b(besok|lusa|hari ini|nanti|pada|hari|dan)\b|\b(" + "|".join(DAYS) + r")\b", " ", title, flags=re.I)
    title = re.sub(r"[\s,.!?]+", " ", title).strip()
    if not title:
        return None
    low = title.lower()
    args["title"] = title[0].upper() + title[1:]
    args["kind"] = "medication" if re.search(r"\b(obat|tablet|vitamin|insulin|kapsul)\b", low) else "water" if re.search(r"minum air|air putih", low) \
        else "appointment" if re.search(r"\b(kontrol|dokter|puskesmas|rumah sakit)\b", low) else "activity"
    return args


def parse(text: str, tz: str) -> tuple[Call | None, str]:
    """Mengembalikan alat yang dipilih, atau jawaban langsung."""
    t = _numbers(text.strip())
    low = t.lower()
    if re.search(r"\b(ingatkan|diingatkan|ingetin|(buat|tambah)\w*\s+pengingat)\b", low):
        args = _reminder(t, tz)
        return (Call("aturan", "create_reminder", args), "") if args else (None, "Jam berapa, dan untuk apa? Contoh: “Ingatkan saya minum obat jam 8 pagi”.")
    if m := re.search(r"\b(kabari|bilang\s+(?:ke|kepada)|hubungi|telepon|telpon|(?:kirim|kirimkan)\s+pesan\s+(?:ke|kepada))\s+(?:anak saya\s+)?([a-z]+(?:\s+(?-i:[A-Z][a-z]+))?)\s*(.*)$", t, re.I):
        body = re.sub(r"^(kalau|bahwa|bilang|katakan|,|:)\s*", "", m[3], flags=re.I).strip(" .") or "Tolong hubungi saya kalau sempat."
        return Call("aturan", "send_message", {"contact_name": m[2], "message": body[0].upper() + body[1:]}), ""
    if m := re.search(r"\b(?:sudah|udah|selesai)\s+(?!ada\b|berapa\b)(.+)$", low):
        if "?" not in t:
            return Call("aturan", "mark_done", {"title": m[1].strip(" .!")[:120]}), ""
    if re.search(r"(perbesar|besarkan|lebih besar|huruf besar|(tulisan|huruf)\w*\s+(terlalu\s+)?kecil(?!kan))", low):
        return Call("aturan", "change_display", {"font": "bigger"}), ""
    if re.search(r"(perkecil|kecilkan|lebih kecil)", low):
        return Call("aturan", "change_display", {"font": "smaller"}), ""
    if "kontras" in low:
        return Call("aturan", "change_display", {"high_contrast": not re.search(r"matikan|nonaktif", low)}), ""
    if re.search(r"(suara|bicara).*(lambat|pelan)", low):
        return Call("aturan", "change_display", {"speech": "slower"}), ""
    if re.search(r"(suara|bicara).*cepat", low):
        return Call("aturan", "change_display", {"speech": "faster"}), ""
    if m := re.search(r"\b(?:buka|ke halaman|tampilkan)\s+(?:halaman\s+)?(\w+)", low):
        if m[1] in PAGES:
            return Call("aturan", "open_page", {"page": PAGES[m[1]]}), ""
    if re.search(r"status sos|sos.*(terkirim|sampai)", low):
        return Call("aturan", "sos_status", {}), ""
    if re.search(r"(siapa.*kontak|daftar kontak|kontak saya)", low):
        return Call("aturan", "list_contacts", {}), ""
    if re.search(r"(jadwal|pengingat|agenda|kegiatan|harus saya lakukan|harus dilakukan|lakukan sekarang)", low):
        return Call("aturan", "get_today", {}), ""
    local = now().astimezone(zone(tz))
    if re.search(r"jam berapa", low):
        return None, f"Sekarang pukul {local:%H.%M}."
    if re.search(r"(tanggal|hari) (berapa|apa)", low):
        return None, f"Hari ini tanggal {local:%d-%m-%Y}."
    if re.match(r"(halo|hai|hi|selamat|assalam)", low):
        return None, "Halo. Ada yang bisa saya bantu? " + HELP
    return None, HELP

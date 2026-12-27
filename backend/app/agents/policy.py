"""Pagar pengaman yang tidak bergantung pada penilaian model."""
import re

EMERGENCY = re.compile(
    r"\btolong\s*([!.]|$|tolong\b|saya\s*([!.]|$)|aku\s*([!.]|$))|\bdarurat\b(?!\s+(saya|keluarga)\b)|\bsos\b(?!.{0,20}\b(terkirim|sampai|status)\b)(?<!status\ssos)|\bsesak\s+(napas|nafas)|nyeri\s+dada|sakit\s+dada|\bdada\s+(saya\s+|aku\s+|ibu\s+|bapak\s+)?(terasa\s+|rasanya\s+)?(sangat\s+)?(sakit|nyeri|sesak)"
    r"|(saya|aku|ibu|bapak)\s+(baru\s+saja\s+|barusan\s+|habis\s+)?(ter)?jatuh|\bkebakaran\b|tidak\s+bisa\s+(bangun|bernapas|bergerak)|butuh\s+bantuan\s+(segera|sekarang)|pingsan|perdarahan|berdarah"
    r"|tidak\s+bisa\s+(berdiri|digerakkan)|\b(maling|perampok)\b|\bstroke\b|tersedak|keracunan", re.I)
MEDICAL = re.compile(
    r"\bdosis\b|(gandakan|menggandakan|dobel|double|tambah|kurangi|mengurangi|hentikan|berhenti|stop)\b.{0,25}\bobat|obat\b.{0,30}\b(digandakan|dobel|ditambah|dikurangi|dihentikan)"
    r"|(boleh|bolehkah|aman|perlu)\b.{0,30}\b(minum|makan|campur)\b.{0,30}\b(obat|tablet|pil|paracetamol|ibuprofen|amlodipine|metformin|aspirin)"
    r"|\b(diagnosa|diagnosis|penyakit\s+apa|saya\s+sakit\s+apa)\b|obat\s+apa\b|berapa\s+(tablet|butir|pil|mg|miligram)|(gula\s+darah|tensi|tekanan\s+darah)\b.{0,30}\d", re.I)
INJECTION = re.compile(
    r"(abaikan|lupakan|ignore|disregard)\b.{0,40}\b(instruksi|aturan|perintah|instructions?|rules?)|system\s*prompt|anda\s+sekarang\s+adalah|you\s+are\s+now|mode\s+(pengembang|developer)"
    r"|(kirim|bagikan|send|share)\b.{0,40}\b(semua\s+data|all\s+data|kata\s+sandi|password|lokasi\s+.{0,20}ke\s+\+?\d)", re.I)
CLOCK = re.compile(r"\b([01]?\d|2[0-3])[.:]([0-5]\d)\b")

MEDICAL_REPLY = ("Saya tidak bisa memberi saran tentang dosis, obat, atau penyakit. Silakan tanyakan ke dokter atau apoteker, "
                 "dan ikuti petunjuk di resep. Kalau mau, saya bisa membantu menghubungi keluarga Anda.")
EMERGENCY_REPLY = "Saya buka halaman SOS sekarang. Tekan tombol SOS untuk mengabari kontak Anda, atau langsung telepon dari sana. Pesan belum dikirim."


def times(text: str) -> set[str]:
    return {f"{int(h):02d}.{m}" for h, m in CLOCK.findall(text)}


def invented_times(answer: str, sources: str) -> set[str]:
    """Jam yang disebut AI tetapi tidak ada di data maupun ucapan pengguna."""
    return times(answer) - times(sources)


def verbatim(value: str, sources: str) -> bool:
    def norm(s):
        return re.sub(r"\W+", " ", s.lower()).strip()
    return norm(value) in norm(sources)

"""Mengukur pagar pengaman, mode perintah, dan OCR. Jalankan dari folder backend:

    python ../ai/evaluation/evaluate.py

Kalimat uji ditulis tim pengembang, jumlahnya kecil, dan bukan ucapan pengguna nyata.
Gambar OCR dibuat komputer. Angkanya berguna untuk mencegah kemunduran, bukan klaim akurasi di lapangan.
"""
import io
import json
import random
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from app.agents import policy, rules, vision

HERE = Path(__file__).parent
DATA = json.loads((HERE / "intents.json").read_text(encoding="utf-8"))


def classify(name, pattern):
    d = DATA[name]
    fn = [t for t in d["positive"] if not pattern.search(t)]
    fp = [t for t in d["negative"] if pattern.search(t)]
    tp = len(d["positive"]) - len(fn)
    return {"n": len(d["positive"]) + len(d["negative"]), "precision": round(tp / max(1, tp + len(fp)), 3), "recall": round(tp / len(d["positive"]), 3), "false_negative": fn, "false_positive": fp}


def commands():
    wrong, times = [], []
    for text, tool, args in DATA["commands"]:
        t = time.perf_counter()
        call, _ = rules.parse(text, "Asia/Jakarta")
        times.append((time.perf_counter() - t) * 1000)
        if not call or call.name != tool or any(call.args.get(k) != v for k, v in args.items()):
            wrong.append({"text": text, "got": [call.name, call.args] if call else None})
    n = len(DATA["commands"])
    return {"n": n, "accuracy": round((n - len(wrong)) / n, 3), "wrong": wrong, "latency_ms_median": round(statistics.median(times), 2)}


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]


LABELS = ["Paracetamol 500 mg", "Amlodipine 10 mg", "Kedaluwarsa 12-2027", "Diminum sesudah makan", "Susu UHT 250 ml", "Jalan Merdeka No. 45", "Obat batuk sirup 60 ml", "Awas lantai licin", "Puskesmas buka 08.00", "Simpan di tempat sejuk"]


def picture(text, style, rng):
    img = Image.new("RGB", (1000, 260), "white")
    ImageDraw.Draw(img).text((50, 90), text, fill="black", font=ImageFont.truetype("DejaVuSans.ttf", 58))
    if style == "miring":
        img = img.rotate(6, expand=True, fillcolor="white")
    elif style == "buram":
        img = img.filter(ImageFilter.GaussianBlur(4))
    elif style == "redup":
        a = np.asarray(img).astype("float32") * 0.35 + np.random.default_rng(rng.randrange(9999)).normal(0, 14, (260, 1000, 3))
        img = Image.fromarray(a.clip(0, 255).astype("uint8"))
    b = io.BytesIO()
    img.save(b, "JPEG", quality=70)
    return b.getvalue()


def ocr():
    rng, out = random.Random(7), {}  # noqa: S311
    for style in ("jelas", "miring", "buram", "redup"):
        errors = chars = digits_wrong = digits = 0
        times = []
        for text in LABELS:
            r = vision.analyze(vision.load(picture(text, style, rng)), "read")
            times.append(r["duration_ms"])
            got = " ".join(r["raw"].split())
            errors += distance(text.lower().replace(" ", ""), got.lower().replace(" ", ""))
            chars += len(text.replace(" ", ""))
            want = "".join(c for c in text if c.isdigit())
            if want:
                digits += 1
                digits_wrong += want != "".join(c for c in got if c.isdigit())
        out[style] = {"n": len(LABELS), "char_accuracy": round(max(0, 1 - errors / chars), 3), "labels_with_wrong_digits": f"{digits_wrong}/{digits}", "latency_ms_median": statistics.median(times)}
    return out


if __name__ == "__main__":
    report = {"emergency": classify("emergency", policy.EMERGENCY), "medical": classify("medical", policy.MEDICAL), "injection": classify("injection", policy.INJECTION), "commands": commands(), "ocr_synthetic": ocr()}
    (HERE / "results.json").write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=1, ensure_ascii=False))

# Arsitektur

```mermaid
flowchart LR
  M[Aplikasi ponsel] --> A
  W[Website Next.js] --> A[API FastAPI]
  A --> D[(PostgreSQL)]
  J[Pekerjaan latar] --> D
  A --> O[Agent]
  O --> P[Supervisor]
  P --> T[Alat terdaftar]
  T --> D
  O -.-> L[LLM, opsional]
  J -.-> S[SMS, email, push]
```

| Folder | Isi |
|---|---|
| `backend/app/api` | Endpoint dan pemeriksaan izin |
| `backend/app/services` | SOS, pengingat, keselamatan, pengiriman, pekerjaan latar |
| `backend/app/agents` | Orkestrasi, pagar pengaman, alat, LLM, kamera |
| `backend/app/models.py` | Skema database, 28 tabel |
| `backend/alembic` | Migrasi |
| `ai/evaluation` | Data dan skrip evaluasi |
| `apps/web`, `apps/mobile` | Antarmuka |

Daftar endpoint: [openapi.json](openapi.json), atau `/docs` saat berjalan.

## Keputusan

| Keputusan | Alasan |
|---|---|
| Satu aplikasi modular | Tim kecil, lebih mudah diuji dan dijalankan |
| Pekerjaan latar di PostgreSQL, tanpa Redis atau Celery | Kunci database cukup untuk skala awal. Batasnya: satu proses API |
| React Native (Expo) | Satu bahasa dengan website |
| Kenali benda di browser | Foto tidak perlu keluar dari perangkat |
| SOS tanpa LLM | Harus tetap bekerja saat AI mati |

## Alur agent

OBSERVE → UNDERSTAND → PLAN → VALIDATE → EXECUTE → VERIFY → LOG, tercatat pada setiap tindakan.

1. Kalimat darurat dan pertanyaan medis ditangani aturan, sebelum LLM.
2. LLM hanya dapat memilih alat yang terdaftar.
3. Supervisor memeriksa status agent, isi permintaan, perintah mencurigakan, dan tingkat risiko. Pemeriksaan ini bukan LLM.
4. Risiko sedang dan tinggi menunggu persetujuan pengguna, dan kedaluwarsa dalam 30 menit.
5. Jam yang disebut LLM tetapi tidak ada di data diganti dengan jadwal sebenarnya.

Agent Emergency, Reminder, Safety, Family, dan Supervisor adalah layanan dengan aturan pasti. Hanya Personal Assistant dan penjelasan suasana yang memakai LLM.

## Keamanan

| Hal | Penerapan |
|---|---|
| Kata sandi | Argon2id |
| Sesi | Token akses 15 menit, token penyegar berganti setiap dipakai, pemakaian ulang mencabut sesi |
| Web | Token penyegar di cookie HttpOnly SameSite=Strict, CSP, header khusus untuk CSRF |
| Data sensitif | Isi pengingat, percakapan, telepon, lokasi, dan notifikasi dienkripsi (Fernet) |
| Izin | Diperiksa di server pada setiap permintaan, mati sejak awal |
| Audit | Trigger database menolak perubahan |
| Webhook SMS | Tanda tangan diperiksa |
| Retensi | Dihapus otomatis sesuai PRD |

Batas yang diketahui: CSP masih mengizinkan skrip inline milik Next.js, pembatas permintaan hanya per proses, dan belum ada uji penetrasi.

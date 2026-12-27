# Panduan pemasangan

## Menjalankan di Windows

1. Pasang [Node.js 20+](https://nodejs.org). Python 3.12 diambil otomatis bila belum ada.
2. Klik dua kali `jalankan.bat`. Pertama kali bisa 5 sampai 15 menit.
3. Browser membuka <http://localhost:3100>. Biarkan jendela hitamnya terbuka.

macOS dan Linux: `node scripts/run.mjs`

Database PostgreSQL ikut terpasang dan datanya ada di folder `.data`.

## Mencoba semua peran

1. Daftar sebagai **Keluarga**, pilih **Siapkan ponsel orang tua**, lalu buat kode.
2. Buka jendela penyamaran, pilih **Masuk dengan kode**, ketik kodenya.
3. Di akun orang tua: buka **Keluarga**, nyalakan izin, lalu **Jadikan kontak SOS**.
4. Buka **SOS**, pilih **Mulai latihan**, dan lihat jendela keluarga.

Admin: saat aplikasi berjalan, klik dua kali `buat-admin.bat`, masuk, lalu aktifkan verifikasi dua langkah di Pengaturan.

## Mengaktifkan layanan luar

Ubah `backend/.env`, lalu jalankan ulang. Jangan pernah mengunggah file ini.

| Layanan | Isian |
|---|---|
| Claude | `LLM_PROVIDER=anthropic`, `LLM_MODEL=claude-haiku-5-5`, `LLM_API_KEY=...` |
| Google Gemini (ada paket gratis) | `LLM_PROVIDER=openai`, `LLM_MODEL=gemini-3.1-flash-lite`, `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `LLM_API_KEY=...` |
| API berformat OpenAI | `LLM_PROVIDER=openai`, `LLM_MODEL=...`, `LLM_API_KEY=...` |
| Ollama di komputer sendiri | `LLM_PROVIDER=openai`, `LLM_MODEL=...`, `LLM_BASE_URL=http://localhost:11434/v1` |
| SMS | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` |

Setelah LLM aktif, setiap pengguna tetap harus mengizinkannya di aplikasi. Status semua layanan terlihat di halaman Admin.

Harga paket diubah di `backend/config/pricing.json`.

## Aplikasi ponsel

```bash
cd apps/mobile
npm install
set EXPO_PUBLIC_API_URL=http://ALAMAT-IP-KOMPUTER:8100   # macOS/Linux: export
npx expo run:android
```

Butuh Android Studio dan ponsel dengan USB debugging. Pengenal suara tidak tersedia di Expo Go. Agar ponsel dapat menjangkau API, jalankan API dengan `--host 0.0.0.0` di jaringan tepercaya. Android menolak alamat `http://` pada versi rilis, jadi pakai HTTPS untuk itu.

Pratinjau di browser: `npm run web`, dengan `WEB_URL=http://localhost:8081` di `backend/.env`.

## Pasang online gratis (Vercel dan Neon)

1. Di [vercel.com/new](https://vercel.com/new), impor repo ini. Pengaturannya sudah ada di `vercel.json`.
2. Isi `GEMINI_API_KEY` dari [Google AI Studio](https://aistudio.google.com/apikey). Tanpa ini aplikasi tetap jalan dalam mode perintah.
3. Di menu **Storage**, buat database **Neon** wilayah Singapura, hubungkan ke proyek, lalu **Redeploy**.

Skema database diperbarui otomatis setiap kali dipasang.

Yang perlu diketahui:

- Paket Hobby Vercel hanya untuk pemakaian **nonkomersial**. Bila mulai menjual paket, pindah ke paket berbayar atau server sendiri.
- Pada paket gratis Gemini, Google dapat memakai isi percakapan untuk mengembangkan produknya. Jangan pakai untuk data pasien.
- Tidak ada proses latar. Pengingat dan pantauan diperiksa saat ada halaman yang terbuka, dan tiap 30 menit oleh GitHub Actions. SOS dijaga sampai sekitar 5 menit setelah dikirim, walau ponsel pengirimnya mati.
- Tanpa SMTP, pengguna yang lupa kata sandi tidak bisa mengatur ulang sendiri.
- Kunci server diturunkan dari kata sandi database. **Jangan mengganti kata sandi database**, karena isi yang terenkripsi tidak akan bisa dibaca lagi. Bila ingin kunci sendiri, isi `SECRET_KEY` dan `DATA_KEY` sebelum ada pengguna.

## Server sendiri

Server Linux dengan Docker dan domain yang sudah mengarah ke server:

```bash
cd backend && cp .env.example .env   # isi SECRET_KEY dan DATA_KEY
cd .. && export DOMAIN=contoh.id DB_PASSWORD=... WS_URL=wss://contoh.id SITE_URL=https://contoh.id
docker compose -f docker-compose.yml -f infrastructure/deployment/compose.prod.yml up -d --build
docker compose exec api python -m app.cli create-admin email@contoh.id "Nama"
```

Caddy mengurus sertifikat HTTPS. Jalankan **satu** proses API saja, karena pesan real-time dan pembatas permintaan disimpan di memori proses.

**Cadangan harian:** `docker compose exec db pg_dump -U nexa -Fc nexa > nexa-$(date +%F).dump`. Simpan `DATA_KEY` di tempat terpisah. Tanpa kunci itu, isi yang terenkripsi tidak dapat dibaca. Coba pulihkan cadangan sebelum rilis.

**Pemantauan:** periksa `/api/v1/health` tiap menit dari layanan luar, serta kartu "SOS gagal" di Admin.

Sebelum dibuka untuk umum, selesaikan daftar di [STATUS.md](STATUS.md#belum-dilakukan).

## Menjalankan uji

```bash
cd backend && pip install -r requirements-dev.txt && pytest          # butuh database nexa_test
cd apps/web && npm test && npx playwright install chromium && E2E_URL=http://localhost:3100 npm run e2e
cd apps/mobile && npm test && npm run typecheck
cd backend && python ../ai/evaluation/evaluate.py
```

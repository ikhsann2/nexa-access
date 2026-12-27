# NEXA ACCESS AGENT

**Technology That Makes Everyday Life Easier, Safer, and More Independent.**

![Status](https://img.shields.io/badge/status-uji%20coba-2563EB)
![Uji](https://img.shields.io/badge/uji%20backend-79%20lulus-16865B)
![Bahasa](https://img.shields.io/badge/dokumen-Bahasa%20Indonesia-101828)

Bayangkan seorang ibu berusia 71 tahun yang tinggal sendiri. Ponselnya mengingatkan jadwal dengan suara. Saat butuh bantuan, ia menekan satu tombol besar. Anaknya di kota lain langsung menerima kabar, dan sang ibu tahu apakah pesannya benar-benar sampai.

Itulah yang ingin dibangun NEXA ACCESS: asisten harian untuk **lansia dan penyandang disabilitas**, bukan sekadar chatbot.

> **Status saat ini:** website, API, database, dan mesin AI sudah berjalan. Aplikasi ponsel sudah dibuat tetapi belum diuji di ponsel nyata. **Belum siap dipakai untuk keadaan darurat sungguhan.** [Rincian status](docs/STATUS.md)

![Halaman depan NEXA ACCESS](docs/images/beranda.jpg)

![Beranda, asisten, SOS, dan asisten kamera](docs/images/ponsel.jpg)

| Keluarga melihat yang dibagikan | SOS muncul di layar keluarga |
|---|---|
| ![Dashboard keluarga](docs/images/keluarga.jpg) | ![SOS masuk](docs/images/sos-keluarga.jpg) |

## Coba langsung

**[nexa-access.vercel.app](https://nexa-access.vercel.app)** bisa dibuka di ponsel dan komputer mana pun. Pakai Chrome agar suara dan kamera bekerja. Pembukaan pertama setelah lama sepi bisa perlu beberapa detik.

## Jalankan di komputer sendiri

Pasang [Node.js 20+](https://nodejs.org), lalu:

- **Windows:** klik dua kali `jalankan.bat`
- **macOS atau Linux:** `node scripts/run.mjs`

Browser akan membuka <http://localhost:3100>. Python dan database ikut terpasang, jadi tidak perlu Docker. [Panduan lengkap](docs/PANDUAN.md)

## Siapa yang dibantu

| Pengguna | Bantuan |
|---|---|
| Lansia | Pengingat bersuara, tombol SOS, tampilan sederhana |
| Tunanetra | Kamera yang membacakan tulisan dan menjelaskan benda |
| Disabilitas motorik | Perintah suara dan tombol besar |
| Keluarga dan pendamping | Kabar penting sesuai izin pengguna |

## Cara kerjanya

```mermaid
flowchart LR
  A[Pengguna bicara atau menekan tombol] --> B[Sistem memahami]
  B --> C{Diizinkan?}
  C -->|Ya| D[Tindakan dijalankan]
  C -->|Belum| E[Minta persetujuan]
  E --> D
  D --> F[Hasil diperiksa]
  F --> G[Status sebenarnya disampaikan]
```

## Yang membuatnya berbeda

- **Kamera yang bisa diajak bicara.** Benda disebutkan langsung saat kamera bergerak, lalu pengguna bisa bertanya tentang yang terlihat.
- **Tidak berpura-pura.** Status "terkirim" hanya muncul bila ada buktinya.
- **SOS tidak bergantung pada AI.** Tombol darurat tetap bekerja saat AI mati, dan telepon biasa tersedia tanpa internet.
- **Pengguna memegang kendali.** Keluarga hanya melihat data yang diizinkan.
- **AI tahu batasnya.** Tidak mendiagnosis dan tidak mengubah dosis obat.
- **Mudah diakses sejak awal.** Huruf besar, kontras tinggi, dan pembaca layar masuk rilis pertama.

## Teknologi

| Bagian | Teknologi | Kegunaan |
|---|---|---|
| Website | Next.js, React, TypeScript, Tailwind CSS, Framer Motion, React Query | Halaman depan dan semua dashboard |
| Aplikasi ponsel | React Native, Expo | Alarm tanpa internet, suara, SOS |
| Backend | Python, FastAPI, SQLAlchemy, Alembic, WebSocket | Aturan bisnis dan pesan real-time |
| Database | PostgreSQL | Penyimpanan, dengan isi sensitif terenkripsi |
| Baca tulisan | RapidOCR (PP-OCR), ONNX Runtime | Membaca label di server sendiri |
| Deteksi langsung | TensorFlow.js, COCO-SSD | Berjalan di ponsel atau browser, gambar tidak dikirim |
| Percakapan dan tanya jawab kamera | Google Gemini, Claude, atau API berformat OpenAI | Butuh API key dan izin pengguna |
| Suara | Web Speech API | Bicara dan mendengar jawaban, termasuk obrolan bersambung |
| Pengujian | Pytest, Vitest, Playwright, axe | Fungsi, izin, dan aksesibilitas |
| Infrastruktur | Vercel, Neon, Docker, GitHub Actions | Versi online, server sendiri, dan uji otomatis |

## Algoritma dan metode

| Metode | Penjelasan sederhana |
|---|---|
| Multi-agent | Beberapa AI dan layanan dengan tugas serta batas berbeda |
| Finite state machine | Status SOS hanya bergerak di jalur yang sah |
| Tool calling | AI mengambil jadwal dari sistem, bukan menebak |
| Idempotency | SOS yang tertekan berkali-kali tetap satu kejadian |
| Retry dan eskalasi | Jika satu jalur gagal, jalur atau kontak lain dicoba |
| CNN (SSDLite MobileNet v2) | Mengenali 80 jenis benda dari kamera |
| Penyaring antar-gambar | Benda baru disebut setelah terlihat di 3 dari 4 gambar terakhir, dan tidak diulang terus |
| Model multimodal | Menjawab pertanyaan bebas tentang gambar |
| Ambang keyakinan | AI berkata "tidak yakin" bila hasilnya meragukan |
| Argon2id dan Fernet | Melindungi kata sandi dan data pribadi |
| Role-Based Access Control | Setiap orang hanya membuka data yang menjadi haknya |

## Dokumen

| Dokumen | Isi |
|---|---|
| [Status dan hasil uji](docs/STATUS.md) | Yang sudah jalan, yang butuh API key, dan yang belum diuji |
| [Panduan](docs/PANDUAN.md) | Pemasangan, API key, aplikasi ponsel, dan deployment |
| [Arsitektur](docs/ARSITEKTUR.md) | Cara kerja sistem, agent, dan keamanan |
| [PRD](docs/PRD.md) | Masalah, persona, kebutuhan, kriteria uji, dan roadmap |
| [API](docs/openapi.json) | Spesifikasi endpoint |

## Perjalanan proyek

- [x] PRD dan arsitektur
- [x] Website, backend, dan database
- [x] Asisten, OCR, dan pengenal benda
- [x] SOS dengan bukti pengiriman
- [x] Kamera langsung dan obrolan bersambung
- [x] Siap dipasang gratis di Vercel dan Neon
- [ ] Uji di ponsel nyata dan bersama pengguna
- [ ] Percakapan LLM, SMS, dan push dengan akun nyata
- [ ] Uji penetrasi dan tinjauan hukum
- [ ] Organisasi dan pembayaran

> NEXA ACCESS bukan pengganti dokter, pendamping, layanan darurat, tongkat, atau anjing pemandu.

---

Dikembangkan oleh [@ikhsann2](https://github.com/ikhsann2).

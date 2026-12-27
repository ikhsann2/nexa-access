# NEXA ACCESS AGENT

**Technology That Makes Everyday Life Easier, Safer, and More Independent.**

![Tahap](https://img.shields.io/badge/tahap-1%20dari%207%3A%20PRD-2563EB)
![Status](https://img.shields.io/badge/status-menunggu%20tinjauan-F5A623)
![Bahasa](https://img.shields.io/badge/dokumen-Bahasa%20Indonesia-101828)

Bayangkan seorang ibu berusia 71 tahun yang tinggal sendiri. Ponselnya mengingatkan jadwal dengan suara. Saat butuh bantuan, ia menekan satu tombol besar. Anaknya di kota lain langsung menerima kabar, dan sang ibu tahu apakah pesannya benar-benar sampai.

Itulah yang ingin dibangun NEXA ACCESS: asisten harian untuk **lansia dan penyandang disabilitas**, bukan sekadar chatbot.

> **Status saat ini:** baru dokumen perencanaan (PRD). Aplikasinya **belum dibuat** dan belum bisa dipakai.

![Halaman PRD NEXA ACCESS](docs/images/prd.png)

## Siapa yang dibantu

| Pengguna | Bantuan yang direncanakan |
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

- **Tidak berpura-pura.** Status "terkirim" hanya muncul bila ada buktinya.
- **SOS tidak bergantung pada AI.** Tombol darurat tetap bekerja saat AI mati, dan telepon biasa tersedia tanpa internet.
- **Pengguna memegang kendali.** Keluarga hanya melihat data yang diizinkan.
- **AI tahu batasnya.** Tidak mendiagnosis dan tidak mengubah dosis obat.
- **Mudah diakses sejak awal.** Huruf besar, kontras tinggi, dan pembaca layar masuk rilis pertama.

## Teknologi

Semua teknologi berikut **direncanakan** dan akan dipastikan di Tahap 2.

| Bagian | Teknologi | Kegunaan |
|---|---|---|
| Aplikasi mobile | Flutter | Aplikasi untuk pengguna dan keluarga |
| Website | React, TypeScript, Framer Motion | Landing page, dashboard keluarga, admin |
| Backend | Python, FastAPI, SQLAlchemy | Aturan bisnis dan API |
| Data | PostgreSQL, Redis | Penyimpanan dan antrean |
| AI | LLM, speech-to-text, text-to-speech, OCR, computer vision | Percakapan dan asisten kamera |
| Pengujian | Vitest, Playwright, Pytest, Flutter test | Memastikan fitur benar-benar bekerja |
| Infrastruktur | Docker | Menjalankan dan merilis sistem |

## Algoritma dan metode

| Metode | Penjelasan sederhana |
|---|---|
| Multi-agent | Beberapa AI dan layanan dengan tugas serta batas berbeda |
| Finite state machine | Status SOS hanya bergerak di jalur yang sah |
| Tool calling | AI mengambil jadwal dari sistem, bukan menebak |
| Idempotency | SOS yang tertekan berkali-kali tetap satu kejadian |
| Retry dan eskalasi | Jika satu jalur gagal, jalur atau kontak lain dicoba |
| Ambang keyakinan | AI berkata "tidak yakin" bila hasilnya meragukan |
| Role-Based Access Control | Setiap orang hanya membuka data yang menjadi haknya |

## Dokumen

| Dokumen | Isi |
|---|---|
| [PRD](docs/PRD.md) | Masalah, persona, alur, kebutuhan, kriteria uji, bisnis, dan roadmap |
| [PRD versi HTML](docs/PRD.html) | Isi yang sama dengan huruf yang bisa diperbesar. Unduh lalu buka di browser |

## Perjalanan proyek

- [x] Tahap 1: Draf PRD
- [ ] Tahap 2: Arsitektur, database, API, dan spesifikasi AI
- [ ] Tahap 3: Desain UI/UX
- [ ] Tahap 4: Website dan aplikasi mobile
- [ ] Tahap 5: Backend
- [ ] Tahap 6: AI Agent
- [ ] Tahap 7: Pengujian dan rilis

> NEXA ACCESS bukan pengganti dokter, pendamping, layanan darurat, tongkat, atau anjing pemandu.

---

Dikembangkan oleh [@ikhsann2](https://github.com/ikhsann2).

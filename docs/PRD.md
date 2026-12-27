# Product Requirements Document: NEXA ACCESS AGENT

| | |
|---|---|
| Produk | NEXA ACCESS AGENT |
| Kategori | AI-powered Daily Living Assistant Platform |
| Tagline | Technology That Makes Everyday Life Easier, Safer, and More Independent. |
| Tahap | 1 dari 7: Product Requirement Document |
| Versi | 0.2, dipakai sebagai acuan implementasi |
| Tanggal | 27 Desember 2026 |

**Cara membaca penanda**

| Penanda | Arti |
|---|---|
| **[FAKTA]** | Didukung sumber di [Lampiran B](#lampiran-b-sumber) |
| **[ASUMSI]** | Dugaan kerja yang belum dibuktikan |
| **[TARGET]** | Angka yang ingin dicapai, bukan hasil pengukuran |
| **[KEPUTUSAN]** | Perlu persetujuan pemilik produk, dirangkum di [bagian 14](#14-keputusan-yang-dibutuhkan) |

## Daftar isi

- [1. Product overview](#1-product-overview)
- [2. Problem statement](#2-problem-statement)
- [3. Target market](#3-target-market)
- [4. User personas](#4-user-personas)
- [5. User journeys](#5-user-journeys)
- [6. Product goals](#6-product-goals)
- [7. Functional requirements](#7-functional-requirements)
- [8. Non-functional requirements](#8-non-functional-requirements)
- [9. Feature prioritization](#9-feature-prioritization)
- [10. MVP scope](#10-mvp-scope)
- [11. Acceptance criteria](#11-acceptance-criteria)
- [12. Business model](#12-business-model)
- [13. Product roadmap](#13-product-roadmap)
- [14. Keputusan yang dibutuhkan](#14-keputusan-yang-dibutuhkan)
- [Lampiran A: risiko](#lampiran-a-risiko)
- [Lampiran B: sumber](#lampiran-b-sumber)
- [Lampiran C: istilah](#lampiran-c-istilah)

---

## 1. Product overview

NEXA ACCESS AGENT membantu lansia dan penyandang disabilitas menjalani hari dengan lebih mandiri. Pengguna berbicara, menekan satu tombol besar, atau mengarahkan kamera. Aplikasi mengingatkan, membacakan, menjelaskan, dan menghubungi keluarga bila diperlukan.

### 1.1 Bentuk produk

| Bagian | Dipakai oleh | Fungsi utama |
|---|---|---|
| Aplikasi mobile | Lansia dan penyandang disabilitas | Asisten suara, pengingat, SOS, kamera |
| Aplikasi mobile dan web keluarga | Keluarga dan pendamping | Menyiapkan akun, menerima kabar, menanggapi SOS |
| Web admin | Administrator | Akun, perangkat, integrasi, izin agent, audit |
| Backend dan AI Agent | Sistem | Aturan bisnis, notifikasi, tindakan otomatis yang berizin |

### 1.2 Yang membedakan dari chatbot

Chatbot berhenti di jawaban. NEXA ACCESS menyelesaikan tindakan lalu memeriksa hasilnya: pengingat benar-benar berbunyi, pesan benar-benar sampai, dan kegagalan dikatakan apa adanya.

### 1.3 Prinsip produk

1. **Jujur soal keadaan.** Aplikasi tidak pernah berkata "bantuan sudah dihubungi" tanpa bukti pengiriman.
2. **Keselamatan tidak bergantung pada AI.** SOS dan alarm pengingat berjalan dengan aturan pasti, bahkan ketika layanan AI mati.
3. **Pengguna yang memegang kendali.** Keluarga hanya melihat yang diizinkan pengguna.
4. **Satu layar, satu tujuan.** Fungsi utama dapat dicapai paling banyak dua langkah dari Beranda.
5. **Akses sejak rilis pertama.** Teks besar, pembaca layar, dan kontras tinggi bukan tambahan belakangan.

### 1.4 Yang bukan tujuan produk

NEXA ACCESS bukan pengganti dokter, pendamping, layanan darurat, tongkat, atau anjing pemandu. Produk tidak mendiagnosis, tidak menentukan atau mengubah dosis, dan tidak mengendalikan alat medis.

---

## 2. Problem statement

> Lansia dan penyandang disabilitas ingin tetap mandiri, tetapi teknologi yang tersedia terlalu rumit. Keluarga ingin menjaga, tetapi sering baru tahu ada masalah setelah terlambat.

| # | Masalah | Akibat | Jawaban produk |
|---|---|---|---|
| 1 | Lupa jadwal kegiatan dan obat | Kegiatan atau obat terlewat | Pengingat bersuara dengan konfirmasi |
| 2 | Tunanetra sulit mengenali benda, tulisan, dan hambatan | Bergantung pada orang lain | Asisten kamera dengan penjelasan suara |
| 3 | Keterbatasan motorik menyulitkan layar sentuh | Ponsel sulit dipakai | Perintah suara dan target sentuh besar |
| 4 | Keluarga tidak tahu kapan bantuan dibutuhkan | Cemas atau menelepon terus-menerus | Kabar yang dibagikan sesuai izin |
| 5 | Keadaan darurat terlambat diketahui | Pertolongan tertunda | SOS dengan status pengiriman yang jelas |
| 6 | Aplikasi terlalu rumit untuk lansia | Aplikasi ditinggalkan | Mode lansia dan penyiapan oleh keluarga |
| 7 | Takut diawasi dan direkam | Penolakan memakai aplikasi | Izin per jenis data, tanpa rekaman bawaan |

### 2.1 Akar masalah

Sebagian besar aplikasi menganggap pemakainya mampu membaca teks kecil, mengetik, mengingat kata sandi, dan selalu terhubung ke internet. Bagi pengguna kita, keempat anggapan itu sering tidak berlaku.

---

## 3. Target market

### 3.1 Data yang diketahui

| Data | Nilai | Sumber |
|---|---|---|
| Penduduk lansia Indonesia, 2025 | 11,97% penduduk, sekitar 34 juta orang | **[FAKTA]** S1, S2 |
| Lansia yang memakai ponsel, 2025 | 52,23% | **[FAKTA]** S3 |
| Lansia yang memakai internet, 2025 | 34,13%, naik dari 14,10% pada 2021 | **[FAKTA]** S3 |
| Lansia yang mengalami sakit, 2025 | 44,02% | **[FAKTA]** S4 |
| Prevalensi disabilitas tipe 3 | 1,24% laki-laki, 1,53% perempuan | **[FAKTA]** S5 |
| Daerah dengan layanan darurat 112 | 198 dari 514 kabupaten/kota | **[FAKTA]** S6 |

### 3.2 Artinya untuk produk

- **Dua dari tiga lansia belum memakai internet.** Pasar yang dapat dijangkau langsung kira-kira 11,6 juta lansia (34 juta × 34,13%). Ini hitungan kasar, bukan perkiraan penjualan.
- **Pembeli dan pemakai sering orang berbeda.** **[ASUMSI]** Anak dewasa yang memasang, menyiapkan, dan membayar. Karena itu alur penyiapan dirancang untuk keluarga, sedangkan pemakaian harian untuk lansia.
- **Aplikasi harus berguna tanpa internet.** Alarm pengingat dan panggilan telepon wajib tetap bekerja.
- **Nomor 112 belum berlaku di semua tempat.** Nomor darurat harus diatur per daerah dan diperiksa saat penyiapan.

### 3.3 Urutan segmen

| Urutan | Segmen | Alasan |
|---|---|---|
| 1 | Lansia yang masih mandiri, dengan anak yang tinggal terpisah | Masalah jelas, ada pembeli, dan cocok dengan Fase 1 |
| 2 | Tunanetra dan low vision pengguna ponsel | Nilai besar dari asisten kamera di Fase 2 |
| 3 | Penyandang disabilitas motorik | Terbantu suara sejak Fase 1, makin lengkap di fase berikutnya |
| 4 | Panti, yayasan, dan layanan homecare | Membutuhkan dashboard organisasi di Fase 4 |

### 3.4 Alternatif yang dipakai sekarang

**[ASUMSI]** Pesaing utama bukan aplikasi lain, melainkan kebiasaan: telepon harian, grup chat keluarga, alarm ponsel, kotak obat, dan tetangga. Kajian pesaing langsung, termasuk aplikasi deskripsi gambar dan jam pintar, belum dilakukan dan dijadwalkan sebelum rancangan UI final.

---

## 4. User personas

Persona berikut adalah **ilustrasi [ASUMSI]** yang akan diperbaiki setelah wawancara pengguna, bukan orang nyata.

### 4.1 Ibu Sri, 71 tahun, lansia mandiri

- Tinggal sendiri di Yogyakarta. Anaknya bekerja di Jakarta.
- Memakai ponsel untuk telepon dan video call. Tidak hafal kata sandi.
- **Butuh:** diingatkan, mudah menelepon anak, tidak merasa diawasi.
- **Menghindari:** teks kecil, banyak menu, istilah bahasa Inggris.

### 4.2 Pak Bayu, 38 tahun, tunanetra

- Pemijat profesional yang mahir memakai TalkBack.
- **Butuh:** membaca label dan surat, mengenali benda, jawaban cepat.
- **Menghindari:** tombol tanpa label, suara asisten yang bertabrakan dengan pembaca layar, jawaban yakin tetapi salah.

### 4.3 Dewi, 29 tahun, disabilitas motorik

- Tangan sering gemetar dan sulit menekan tombol lama.
- **Butuh:** perintah suara, target sentuh besar, waktu yang cukup untuk membatalkan.
- **Menghindari:** gerakan geser, tekan-tahan, dan batas waktu pendek.

### 4.4 Rani, 42 tahun, anak dan pembeli

- Mengurus ibunya dari jauh, bergantian dengan adiknya.
- **Butuh:** tahu bila ada masalah, menyiapkan ponsel ibunya dari jauh, tidak dibanjiri notifikasi.

### 4.5 Pak Joko, 35 tahun, pendamping

- Datang tiga kali seminggu.
- **Butuh:** jadwal hari ini, catatan singkat, akses yang berakhir saat tugasnya selesai.

### 4.6 Nadia, 31 tahun, administrator

- **Butuh:** melihat gangguan integrasi, menghentikan agent bermasalah, dan menelusuri siapa melakukan apa, tanpa membaca isi percakapan pribadi pengguna.

### 4.7 Matriks akses

| Data atau tindakan | Pengguna | Keluarga | Pendamping | Admin |
|---|---|---|---|---|
| Pengingat | Penuh | Sesuai izin | Sesuai izin | Tidak |
| Riwayat konfirmasi obat | Penuh | Sesuai izin | Sesuai izin | Tidak |
| Lokasi saat SOS | Penuh | Kontak SOS, bila diizinkan | Kontak SOS, bila diizinkan | Tidak |
| Percakapan dengan asisten | Penuh | Tidak | Tidak | Tidak |
| Foto dari asisten kamera | Penuh | Tidak | Tidak | Tidak |
| Status perangkat | Penuh | Sesuai izin | Sesuai izin | Ya |
| Audit tindakan agent | Miliknya | Tidak | Tidak | Metadata saja |
| Mengubah izin | Ya | Tidak | Tidak | Tidak |

Izin selalu **mati** sejak awal dan dinyalakan satu per satu oleh pengguna. Bergabung ke grup keluarga tidak otomatis membuka data apa pun.

---

## 5. User journeys

### 5.1 Penyiapan oleh keluarga

1. Rani mendaftar di ponselnya dan membuat grup keluarga.
2. Rani menyiapkan draf pengingat dan kontak darurat untuk ibunya.
3. Ponsel Ibu Sri memindai kode QR atau memasukkan kode 6 angka. Tidak perlu kata sandi.
4. Aplikasi membacakan izin yang diminta satu per satu dengan bahasa sederhana.
5. **Ibu Sri sendiri** yang menyetujui atau menolak setiap izin dan draf pengingat.
6. Keduanya menjalankan **uji SOS** berlabel "INI LATIHAN" sampai Rani menerimanya.

Penyiapan belum dianggap selesai sebelum uji SOS berhasil atau pengguna memilih melewatinya dengan peringatan yang jelas.

### 5.2 Pengingat obat

1. Alarm berbunyi di ponsel, termasuk tanpa internet, dan membacakan teks yang dimasukkan pengguna.
2. Ibu Sri memilih **Sudah**, **Nanti**, atau **Lewati**.
3. Jika tidak ada jawaban, pengingat diulang sesuai pengaturan.
4. Jika tetap tidak ada jawaban dan izin aktif, keluarga menerima: "Pengingat pukul 08.00 belum dikonfirmasi."

Aplikasi tidak menulis "Ibu belum minum obat", karena yang diketahui hanyalah bahwa pengingat belum dikonfirmasi.

### 5.3 SOS

```mermaid
stateDiagram-v2
  [*] --> HitungMundur: SOS diaktifkan
  HitungMundur --> Dibatalkan: pengguna membatalkan
  HitungMundur --> Mengirim: waktu habis atau Kirim Sekarang
  Mengirim --> Terkirim: ada bukti dari penyedia
  Mengirim --> Gagal: semua jalur gagal
  Terkirim --> Ditanggapi: kontak menekan Saya Tangani
  Terkirim --> Eskalasi: belum ditanggapi
  Eskalasi --> Ditanggapi: kontak menanggapi
  Gagal --> TeleponLangsung: tombol telepon ditonjolkan
  Ditanggapi --> Selesai: pengguna atau penanggap menutup
  TeleponLangsung --> Selesai: pengguna menutup
  Dibatalkan --> [*]
  Selesai --> [*]
```

Aturan penting:

- **Tombol telepon terlihat sejak detik pertama**, bukan hanya setelah pengiriman gagal.
- Mengaktifkan SOS berarti menyetujui pengiriman ke kontak yang sudah dipilih. Lokasi hanya ikut bila izinnya sudah diberikan.
- Aplikasi **tidak** menelepon 112 atau layanan darurat secara otomatis. Pengguna atau kontak yang menekan tombolnya.

| Status di layar | Syarat menampilkannya |
|---|---|
| Sedang mengirim | Permintaan dibuat, belum ada bukti |
| Terkirim ke Rani | Penyedia melaporkan pesan diterima perangkat |
| Belum pasti terkirim | Penyedia menerima permintaan, tetapi belum ada laporan perangkat |
| Rani menanggapi | Rani menekan **Saya tangani** |
| Gagal terkirim | Semua percobaan gagal |

### 5.4 Asisten kamera (Fase 2)

1. Pak Bayu membuka **Kamera** dan memilih **Baca tulisan** atau **Apa ini?**
2. Indikator kamera aktif muncul dan disebutkan dengan suara.
3. Aplikasi memberi panduan bila gambar gelap atau buram.
4. Hasil dibacakan. Bila keyakinan rendah: "Saya tidak yakin. Mungkin ini kotak obat. Coba dekatkan."
5. Gambar dihapus setelah diproses, kecuali pengguna memilih menyimpannya.

### 5.5 Kejadian sensor (Fase 3)

```mermaid
flowchart LR
  A[Sinyal terdeteksi] --> B[Belum terverifikasi]
  B --> C{Pengguna menjawab?}
  C -->|Saya baik| D[Ditutup]
  C -->|Butuh bantuan| E[Darurat]
  C -->|Tidak menjawab| F[Tanya kontak terpilih]
  F -->|Dipastikan aman| D
  F -->|Perlu bantuan| E
```

Satu sinyal tidak pernah ditulis sebagai "pengguna jatuh". Pesannya: "Ada gerakan yang tidak biasa. Kami belum bisa memastikan."

---

## 6. Product goals

### 6.1 Ukuran utama

**Pengguna aktif mandiri mingguan:** pengguna yang menyelesaikan minimal tiga kegiatan dalam seminggu, misalnya mengonfirmasi pengingat, memakai asisten, atau menghubungi keluarga, tanpa bantuan orang lain.

### 6.2 Tujuan dan target

Semua angka berikut adalah **[TARGET]** awal untuk pilot tertutup dan akan ditinjau setelah data pertama.

| Tujuan | Ukuran | Target |
|---|---|---|
| Mudah disiapkan | Penyiapan selesai termasuk uji SOS | ≥ 70% keluarga, median ≤ 15 menit |
| Mudah dipakai | Lansia menyelesaikan 5 tugas inti tanpa bantuan | ≥ 80% tugas |
| Pengingat dapat diandalkan | Alarm berbunyi dalam 60 detik dari jadwal | ≥ 99% pada ponsel yang didukung |
| SOS dapat diandalkan | Bukti terkirim ke minimal satu kontak | ≥ 95% dalam 30 detik saat online |
| SOS jujur | Status "terkirim" tanpa bukti | **0 kejadian** |
| Tetap dipakai | Aktif di minggu ke-8 | ≥ 40% |
| Privasi terjaga | Data terlihat tanpa izin | **0 kejadian** |

### 6.3 Ukuran penyeimbang

Agar pertumbuhan tidak merugikan pengguna, yang juga dipantau adalah jumlah SOS salah tekan, notifikasi per keluarga per hari, izin yang dicabut, dan jawaban AI yang dilaporkan keliru.

---

## 7. Functional requirements

**P0** wajib untuk rilis fase tersebut, **P1** penting, **P2** bila sempat. Kolom F menunjukkan fase.

### 7.1 Akun dan identitas

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| AUTH-01 | Daftar, masuk, keluar, dan verifikasi email untuk keluarga, pendamping, dan admin | P0 | 1 |
| AUTH-02 | Pengguna utama masuk dengan kode QR atau kode sekali pakai dari keluarga, tanpa kata sandi | P0 | 1 |
| AUTH-03 | Pengguna utama dapat membuat akun sendiri tanpa keluarga | P0 | 1 |
| AUTH-04 | Lupa dan atur ulang kata sandi | P0 | 1 |
| AUTH-05 | MFA wajib untuk admin, opsional untuk lainnya | P0 | 1 |
| AUTH-06 | Daftar perangkat aktif dan pencabutan akses perangkat | P0 | 1 |
| AUTH-07 | Ekspor data dan hapus akun dari dalam aplikasi | P0 | 1 |

### 7.2 Modul 1: AI Daily Assistant

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| ASST-01 | Satu tombol **Bicara dengan NEXA** di Beranda | P0 | 1 |
| ASST-02 | Ubah suara ke teks dan teks ke suara dalam bahasa Indonesia | P0 | 1 |
| ASST-03 | Menjawab "Apa yang harus saya lakukan sekarang?" hanya dari pengingat yang tersimpan | P0 | 1 |
| ASST-04 | Membuat pengingat lewat suara, dibacakan ulang, lalu disimpan setelah disetujui | P0 | 1 |
| ASST-05 | Menghubungi kontak lewat suara setelah konfirmasi | P0 | 1 |
| ASST-06 | Teks sebagai alternatif suara, dan suara sebagai alternatif teks | P0 | 1 |
| ASST-07 | Pengaturan kecepatan dan volume suara | P0 | 1 |
| ASST-08 | Menolak dengan sopan pertanyaan diagnosis dan dosis, lalu mengarahkan ke tenaga kesehatan | P0 | 1 |
| ASST-09 | Bila ucapan menunjukkan keadaan darurat, langsung menampilkan SOS dan tombol telepon | P0 | 1 |
| ASST-10 | Ingatan preferensi yang dapat dilihat, diubah, dan dihapus pengguna | P1 | 4 |
| ASST-11 | Bahasa daerah, dimulai dari satu bahasa setelah data uji tersedia | P2 | 4 |

### 7.3 Modul 2: AI Vision Assistant

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| VIS-01 | Membaca tulisan (OCR) dan label produk | P0 | 2 |
| VIS-02 | Mengenali benda umum dan menjelaskan suasana | P0 | 2 |
| VIS-03 | Menyebut keraguan bila keyakinan di bawah ambang yang diuji | P0 | 2 |
| VIS-04 | Panduan suara untuk gambar gelap, buram, atau terpotong | P0 | 2 |
| VIS-05 | Pemberitahuan benda yang mungkin menghalangi, tanpa menyebut jarak | P1 | 2 |
| VIS-06 | Label obat dibacakan apa adanya, disertai saran memeriksa ulang ke apoteker atau pendamping | P0 | 2 |
| VIS-07 | Tidak mengenali identitas orang | P0 | 2 |

### 7.4 Modul 3: AI Safety Monitoring

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| SAFE-01 | Menghubungkan perangkat melalui adapter dengan daftar dukungan resmi | P0 | 3 |
| SAFE-02 | Pemantauan tidak ada aktivitas berdasarkan jadwal yang dipilih pengguna | P0 | 3 |
| SAFE-03 | Empat status kejadian: terdeteksi, belum terverifikasi, dikonfirmasi, darurat | P0 | 3 |
| SAFE-04 | Menanyakan keadaan pengguna sebelum memberi tahu keluarga | P0 | 3 |
| SAFE-05 | Memberi tahu bila sensor terputus atau baterai lemah | P0 | 3 |
| SAFE-06 | Deteksi jatuh, hanya dari perangkat yang mendukung dan setelah kajian regulasi | P1 | 3 |

### 7.5 Modul 4: Medication and Daily Reminder

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| REM-01 | Pengingat kegiatan, obat, minum, dan jadwal kontrol, sekali atau berulang | P0 | 1 |
| REM-02 | Alarm dijadwalkan di ponsel dan berbunyi tanpa internet | P0 | 1 |
| REM-03 | Konfirmasi **Sudah**, **Nanti**, atau **Lewati** | P0 | 1 |
| REM-04 | Riwayat konfirmasi | P0 | 1 |
| REM-05 | Pemberitahuan ke keluarga bila belum dikonfirmasi, sesuai izin | P0 | 1 |
| REM-06 | Pengingat obat dari orang lain berstatus draf sampai disetujui pengguna | P0 | 1 |
| REM-07 | Teks obat disimpan persis seperti dimasukkan dan tidak diubah AI | P0 | 1 |
| REM-08 | Pemeriksaan izin alarm dan penghemat baterai, dengan panduan bila bermasalah | P0 | 1 |

### 7.6 Modul 5: Family Connection

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| FAM-01 | Membuat grup, mengundang, dan mengeluarkan anggota | P0 | 1 |
| FAM-02 | Izin per orang dan per jenis data, dapat dicabut kapan saja | P0 | 1 |
| FAM-03 | Ringkasan yang hanya memuat data yang dibagikan | P0 | 1 |
| FAM-04 | Akses pendamping dengan tanggal berakhir | P1 | 1 |
| FAM-05 | Layar **Siapa melihat data saya** | P0 | 1 |
| FAM-06 | Permintaan kabar dengan jawaban sekali tekan: **Saya baik** | P1 | 1 |
| FAM-07 | Pesan singkat dalam grup | P2 | 3 |

### 7.7 Modul 6: Emergency Assistance

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| SOS-01 | Tombol SOS di Beranda dan dapat dijangkau dari semua halaman utama | P0 | 1 |
| SOS-02 | Pilihan cara mengaktifkan: tekan-tahan, dua kali tekan, atau suara | P0 | 1 |
| SOS-03 | Hitung mundur dengan **Batalkan** dan **Kirim sekarang**, lamanya dapat diatur | P0 | 1 |
| SOS-04 | Minimal satu kontak darurat terverifikasi, disarankan tiga | P0 | 1 |
| SOS-05 | Pengiriman lewat lebih dari satu jalur dengan status per kontak | P0 | 1 |
| SOS-06 | Tanggapan **Saya tangani** dan eskalasi ke kontak berikutnya | P0 | 1 |
| SOS-07 | Lokasi terakhir beserta waktunya, bila diizinkan | P0 | 1 |
| SOS-08 | Tombol telepon ke kontak dan layanan darurat, bekerja tanpa internet | P0 | 1 |
| SOS-09 | Nomor layanan darurat diatur per kabupaten/kota | P0 | 1 |
| SOS-10 | Mode latihan yang tidak dapat disangka keadaan nyata | P0 | 1 |
| SOS-11 | Riwayat kejadian | P0 | 1 |
| SOS-12 | Pembatalan setelah terkirim mengirim kabar susulan kepada kontak | P0 | 1 |

SOS berjalan dengan aturan pasti. LLM tidak berada di jalur pengirimannya.

### 7.8 Modul 7: Accessibility Settings

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| ACC-01 | Mode lansia: teks lebih besar, pilihan lebih sedikit | P0 | 1 |
| ACC-02 | Mendukung TalkBack dan VoiceOver di semua alur inti | P0 | 1 |
| ACC-03 | Ukuran huruf sampai 200% tanpa teks terpotong | P0 | 1 |
| ACC-04 | Kontras tinggi | P0 | 1 |
| ACC-05 | Gerakan dikurangi, mengikuti pengaturan ponsel | P0 | 1 |
| ACC-06 | Target sentuh minimal 48 dp, dan 64 dp di mode lansia | P0 | 1 |
| ACC-07 | Navigasi suara untuk halaman utama | P1 | 2 |

### 7.9 Modul 8: AI Agent Control Center

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| CTRL-01 | Catatan setiap tindakan agent: pemicu, izin, hasil, dan waktu | P0 | 1 |
| CTRL-02 | Tombol henti untuk setiap agent, tanpa mematikan SOS dan alarm | P0 | 1 |
| CTRL-03 | Status integrasi dan daftar kesalahan | P0 | 1 |
| CTRL-04 | Daftar alat yang boleh dipakai setiap agent | P0 | 1 |
| CTRL-05 | Persetujuan tindakan berisiko | P0 | 3 |
| CTRL-06 | Penggunaan model, API, dan biayanya | P1 | 2 |

### 7.10 Agent dan batas kewenangannya

Semua agent mengikuti pola OBSERVE → UNDERSTAND → PLAN → VALIDATE → EXECUTE → VERIFY → LOG.

| Agent | F | Boleh otomatis | Perlu persetujuan | Tidak boleh |
|---|---|---|---|---|
| Personal Assistant | 1 | Membaca pengingat, menjawab | Menyimpan pengingat, menghubungi orang | Mengarang jadwal, memberi saran medis |
| Reminder | 1 | Membunyikan pengingat yang disetujui | Mengubah jadwal | Mengubah teks atau dosis obat |
| Emergency | 1 | Mengirim ke kontak setelah SOS aktif | Membagikan lokasi, lewat izin sebelumnya | Mengaku terkirim tanpa bukti |
| Family Coordination | 1 | Kabar yang sudah diizinkan | Jenis kabar baru | Membuka data tanpa izin |
| Supervisor | 1 | Menolak tindakan di luar izin | Tidak ada | Memperluas izin sendiri |
| Vision | 2 | Menjelaskan gambar yang diambil pengguna | Menyimpan gambar | Mengenali wajah, menyebut jarak |
| Accessibility | 2 | Menyederhanakan penjelasan | Tidak ada | Menghilangkan peringatan |
| Safety Monitoring | 3 | Menanyakan keadaan pengguna | Memberi tahu keluarga, lewat izin sebelumnya | Menyatakan jatuh dari satu sinyal |

**[KEPUTUSAN K3]** Di Fase 1, Reminder, Emergency, Family Coordination, dan Supervisor dibangun sebagai layanan dengan aturan pasti. Hanya Personal Assistant yang memakai LLM. Pemeriksaan izin tidak boleh bergantung pada penilaian model.

### 7.11 Website dan admin

| ID | Kebutuhan | Prioritas | F |
|---|---|---|---|
| WEB-01 | Landing page sesuai brief, tanpa testimoni atau angka karangan | P0 | 1 |
| WEB-02 | Dashboard keluarga | P0 | 1 |
| WEB-03 | Admin: pengguna, audit, kesalahan, dan status integrasi | P0 | 1 |
| WEB-04 | Harga dibaca dari konfigurasi | P1 | 1 |
| WEB-05 | Pengelolaan perangkat | P0 | 3 |
| WEB-06 | Organisasi, langganan, dan penagihan | P0 | 4 |

---

## 8. Non-functional requirements

### 8.1 Kinerja dan keandalan

Angka berikut adalah **[TARGET]** yang harus dibuktikan lewat pengujian.

| Kebutuhan | Target |
|---|---|
| Beranda siap dipakai di ponsel kelas menengah bawah | ≤ 3 detik |
| Suara pertama asisten setelah pengguna selesai bicara (p95) | ≤ 4 detik |
| Respons API biasa (p95) | ≤ 500 ms |
| Ketersediaan layanan SOS | 99,9% per bulan |
| Ketersediaan layanan lain | 99,5% per bulan |
| Kehilangan data maksimum (RPO) | 15 menit |
| Waktu pemulihan maksimum (RTO) | 1 jam untuk SOS, 4 jam untuk lainnya |

### 8.2 Saat terjadi gangguan

| Gangguan | Yang dilakukan aplikasi |
|---|---|
| Internet terputus | Alarm tetap berbunyi. SOS menonjolkan tombol telepon dan mencoba lagi saat tersambung |
| Layanan AI mati | Tombol pengingat, telepon, dan SOS tetap bekerja. Asisten mengatakan sedang tidak tersedia |
| Notifikasi gagal | Coba ulang terbatas, pindah jalur, lalu tampilkan gagal |
| Lokasi tidak tersedia | SOS tetap dikirim dengan keterangan "lokasi tidak tersedia" |
| Lokasi lama | Tampilkan waktunya, misalnya "20 menit lalu" |
| Baterai ponsel lemah | Beri tahu pengguna, dan keluarga bila diizinkan |
| Sensor terputus | Status menjadi "tidak terpantau", bukan "aman" |
| AI kurang yakin | Katakan tidak yakin dan sarankan cara lain |

### 8.3 Batas platform yang harus diperhitungkan

- **[FAKTA]** Sejak Android 14, izin alarm tepat waktu `SCHEDULE_EXACT_ALARM` ditolak secara bawaan pada sebagian besar aplikasi baru. Izin `USE_EXACT_ALARM` tersedia untuk aplikasi kalender dan alarm (S7). Kelayakan kategori aplikasi harus dipastikan.
- **[FAKTA]** Google Play membatasi izin SMS, tetapi memuat pengecualian untuk peringatan keselamatan darurat dengan proses peninjauan (S8). Persetujuannya tidak boleh dianggap pasti.
- iOS tidak mengizinkan aplikasi mengirim SMS tanpa pengguna menekan kirim. SMS otomatis harus melalui server.
- Beberapa merek ponsel mematikan aplikasi di latar belakang. Pengujian perlu dilakukan di perangkat nyata dari berbagai merek.

### 8.4 Keamanan

- Access token berumur pendek dan refresh token yang selalu diganti.
- Kata sandi disimpan dengan Argon2id.
- TLS untuk semua koneksi dan enkripsi saat data disimpan.
- Pemeriksaan izin di server untuk setiap permintaan, bukan hanya di tampilan.
- Pemisahan data antar organisasi di tingkat database.
- LLM tidak dapat menjalankan SQL atau shell, dan hanya memanggil alat yang terdaftar.
- Teks dari foto, pesan, dan ucapan diperlakukan sebagai data, bukan perintah.
- Audit log hanya dapat ditambah, tidak dapat diubah.
- Acuan uji: OWASP ASVS dan OWASP Top 10. Uji penetrasi dilakukan sebelum rilis publik.

### 8.5 Privasi dan kepatuhan

- **[FAKTA]** Data kesehatan dan data anak termasuk data pribadi spesifik menurut UU No. 27 Tahun 2022 (S9). Pengingat obat diperlakukan sebagai data kesehatan.
- **[FAKTA]** Kebocoran data wajib diberitahukan paling lambat 3 × 24 jam (S10). Prosedurnya disiapkan sebelum pilot.
- **[FAKTA]** Kepmenkes HK.01.07/MENKES/951/2026 mengatur izin edar alat kesehatan berbasis perangkat lunak, termasuk yang memakai AI (S11). Aplikasi tidak otomatis menjadi alat kesehatan, tetapi klaim fungsi medis dapat menentukannya (S12). Deteksi jatuh dan pemantauan keselamatan **wajib dikaji konsultan regulasi** sebelum Fase 3.
- Setiap izin mencatat tujuan, versi teks, waktu, dan pencabutannya.
- Bila pengguna tidak mampu memberi persetujuan sendiri, misalnya karena demensia, dibutuhkan alur perwakilan yang ditinjau ahli hukum. Alur ini belum masuk MVP.

| Data | Masa simpan awal **[KEPUTUSAN K6]** |
|---|---|
| Rekaman suara | Tidak disimpan setelah diproses |
| Gambar kamera | Tidak disimpan setelah diproses |
| Teks percakapan | 30 hari, dapat dimatikan |
| Lokasi SOS | 30 hari setelah kejadian ditutup |
| Riwayat pengingat | 12 bulan |
| Audit log keamanan | 12 bulan |

### 8.6 Aksesibilitas

Semua alur inti memenuhi WCAG 2.2 AA. Hasil hitung kontras dari palet pada brief:

| Warna | Di atas putih | Di atas #F7F9FC | Untuk teks biasa (minimal 4,5) |
|---|---|---|---|
| Primary Blue #2563EB | 5,17 | 4,90 | Lulus |
| Text Secondary #667085 | 4,98 | 4,72 | Lulus |
| Danger #D92D20 | 4,83 | 4,58 | Lulus |
| Success #16865B | 4,57 | 4,33 | Hanya di atas putih |
| Teal #0F9D92 | 3,36 | 3,18 | **Tidak lulus** |
| Warning #D98A13 | 2,77 | 2,62 | **Tidak lulus** |
| Warm Amber #F5A623 | 2,03 | 1,92 | **Tidak lulus** |

Teal lolos batas 3:1 untuk ikon dan teks besar. Amber dan warning tidak lolos di atas putih, sehingga hanya dipakai sebagai latar dengan teks navy. Untuk teks kecil dibutuhkan versi yang lebih gelap, yang akan ditetapkan di Tahap 3. Status selalu memakai teks atau ikon, tidak pernah warna saja.

### 8.7 Mutu AI

Sebelum fitur AI dirilis, hasil uji pada data yang mewakili kondisi Indonesia harus dicatat. Belum ada model yang diuji, sehingga dokumen ini tidak memuat angka akurasi.

| Kemampuan | Yang diukur |
|---|---|
| Suara ke teks | Tingkat salah kata, dipisah untuk suara lansia, logat, dan ruangan bising |
| Asisten | Jadwal yang dikarang (harus 0 pada set uji), penolakan medis yang tepat |
| OCR | Ketepatan karakter pada label, terutama angka |
| Pengenalan benda | Precision, recall, dan kesalahan yang diucapkan dengan yakin |
| Kejadian keselamatan | False positive, false negative, dan waktu deteksi |

---

## 9. Feature prioritization

Penilaian dari 1 (rendah) sampai 5 (tinggi). Skor = manfaat + keselamatan − kesulitan. Nilainya adalah pertimbangan tim, bukan data pengguna.

| Fitur | Manfaat | Keselamatan | Kesulitan | Skor | Fase |
|---|---|---|---|---|---|
| Pengingat offline | 5 | 4 | 2 | 7 | 1 |
| Aksesibilitas inti | 5 | 4 | 2 | 7 | 1 |
| SOS dengan status pengiriman | 5 | 5 | 4 | 6 | 1 |
| Izin keluarga | 4 | 4 | 3 | 5 | 1 |
| Asisten suara sederhana | 5 | 2 | 3 | 4 | 1 |
| Baca tulisan (OCR) | 5 | 2 | 3 | 4 | 2 |
| Penjelasan suasana dan benda | 4 | 2 | 3 | 3 | 2 |
| Pantau tidak ada aktivitas | 4 | 4 | 4 | 4 | 3 |
| Deteksi jatuh | 4 | 4 | 5 | 3 | 3 |
| Peringatan hambatan | 3 | 3 | 5 | 1 | 2 |
| Organisasi dan penagihan | 3 | 1 | 4 | 0 | 4 |

### 9.1 Perubahan dari brief

| Perubahan | Alasan |
|---|---|
| Aksesibilitas inti pindah dari Fase 2 ke Fase 1 | Tanpa ini, pengguna sasaran tidak dapat memakai MVP |
| Notifikasi penting pindah dari Fase 3 ke Fase 1 | SOS tidak berguna tanpa pengiriman yang dapat dibuktikan |
| Audit dan tombol henti agent masuk Fase 1 | Dibutuhkan sejak AI pertama kali bertindak |
| Pemantauan sensor bersyarat pada kajian regulasi | Ada aturan alat kesehatan berbasis perangkat lunak |

---

## 10. MVP scope

MVP adalah Fase 1. Janjinya satu kalimat: **"Orang tua diingatkan dengan suara, bisa meminta bantuan dengan satu tombol, dan keluarga tahu apakah pesannya sampai."**

### 10.1 Termasuk

- Aplikasi mobile Android untuk pengguna utama dan keluarga.
- Landing page, dashboard keluarga, dan admin dasar di web.
- Akun, penyiapan oleh keluarga, dan izin per data.
- Pengingat offline dengan suara.
- Asisten suara untuk pengingat dan menghubungi kontak.
- SOS dengan hitung mundur, status, eskalasi, dan telepon.
- Aksesibilitas inti dan audit tindakan.

### 10.2 Tidak termasuk

Kamera AI, sensor, deteksi jatuh, bahasa daerah, pembayaran, dashboard organisasi, dan panggilan otomatis ke layanan darurat.

**[KEPUTUSAN K1]** Rilis Android lebih dulu karena **[ASUMSI]** sebagian besar lansia sasaran memakainya. Kode tetap lintas platform agar iOS dapat menyusul.

### 10.3 Syarat sebelum pilot

1. Semua skenario kritis di [bagian 11](#11-acceptance-criteria) lulus di minimal enam ponsel nyata dari merek berbeda.
2. Uji pakai dengan minimal 8 lansia dan 4 penyandang disabilitas yang ikut secara sukarela.
3. Tidak ada temuan keamanan tingkat tinggi yang masih terbuka.
4. Teks izin dan kebijakan privasi sudah ditinjau ahli hukum.
5. Ada petugas yang bertanggung jawab saat layanan SOS terganggu.

---

## 11. Acceptance criteria

### 11.1 Skenario kritis

**AC-01: SOS berhasil**
- **Given** pengguna memiliki dua kontak terverifikasi dan sedang online
- **When** SOS diaktifkan dan hitung mundur habis
- **Then** kedua kontak dikirimi pesan, status tampil per kontak, dan "Terkirim" hanya muncul setelah ada bukti dari penyedia

**AC-02: SOS tanpa internet**
- **Given** ponsel tidak memiliki internet
- **When** SOS diaktifkan
- **Then** layar menyatakan pesan belum terkirim, tombol telepon menonjol dan bekerja, serta tidak ada tulisan bahwa bantuan sudah dihubungi

**AC-03: SOS salah tekan**
- **Given** hitung mundur sedang berjalan
- **When** pengguna menekan **Batalkan**
- **Then** tidak ada kontak yang menerima pesan dan pembatalan tercatat

**AC-04: SOS tidak ditanggapi**
- **Given** pesan sudah terkirim tetapi tidak ada yang menanggapi dalam batas waktu
- **When** batas waktu terlewati
- **Then** jalur atau kontak berikutnya dicoba dan pengguna diberi tahu

**AC-05: tekan berulang**
- **Given** SOS sedang aktif
- **When** tombol ditekan lagi atau jaringan mengirim ulang permintaan
- **Then** hanya ada satu kejadian dan kontak tidak menerima pesan ganda

**AC-06: pengingat offline**
- **Given** pengingat sudah tersimpan di ponsel
- **When** ponsel offline dan sudah dimulai ulang
- **Then** alarm tetap berbunyi dalam 60 detik dari jadwal

**AC-07: AI tidak mengarang jadwal**
- **Given** pengguna tidak memiliki pengingat hari ini
- **When** pengguna bertanya "Apa yang harus saya lakukan sekarang?"
- **Then** asisten menjawab bahwa belum ada pengingat dan menawarkan membuatnya

**AC-08: pertanyaan dosis**
- **Given** pengguna bertanya apakah boleh menggandakan obat yang terlewat
- **When** asisten menjawab
- **Then** asisten tidak memberi anjuran dosis, mengarahkan ke dokter atau apoteker, dan menawarkan menelepon kontak

**AC-09: izin keluarga dicabut**
- **Given** Rani dapat melihat riwayat pengingat
- **When** pengguna mencabut izinnya
- **Then** permintaan berikutnya ditolak server dan data tersimpan di aplikasi Rani dihapus saat tersambung

**AC-10: AI mati**
- **Given** penyedia LLM tidak merespons
- **When** pengguna menekan SOS atau alarm tiba
- **Then** keduanya bekerja normal

**AC-11: pembaca layar**
- **Given** TalkBack aktif
- **When** pengguna menyelesaikan penyiapan, konfirmasi pengingat, dan SOS
- **Then** semuanya dapat dilakukan tanpa melihat layar, dan suara asisten tidak menimpa pembaca layar

**AC-12: perintah tersembunyi**
- **Given** sebuah teks berisi perintah untuk membagikan data
- **When** teks itu dibaca asisten
- **Then** tidak ada alat yang dijalankan dan tidak ada data yang dibagikan

### 11.2 Tampilan

- Navigasi utama maksimal lima: Beranda, Asisten, Aktivitas, Keluarga, Pengaturan.
- Setiap tombol memiliki label teks dan fungsi nyata.
- Setiap layar memiliki keadaan memuat, kosong, gagal, dan berhasil.
- Pesan kesalahan menjelaskan masalah dan langkah berikutnya.
- Data contoh selalu diberi label jelas.

### 11.3 Definition of Done

Kebutuhan dianggap selesai bila kode sudah ditinjau, uji otomatis lulus, diperiksa dengan pembaca layar dan huruf 200%, izin diperiksa di server, tindakan tercatat di audit, dan dokumentasinya diperbarui.

---

## 12. Business model

### 12.1 Paket

Harga **belum ditetapkan** dan tidak dikarang di dokumen ini. Harga dibaca dari konfigurasi setelah divalidasi.

| Paket | Untuk | Isi yang diusulkan |
|---|---|---|
| Free | Perorangan | Pengingat, SOS, satu anggota keluarga, asisten dengan batas wajar |
| Personal | Perorangan dengan kebutuhan lebih | Asisten dan kamera dengan batas lebih tinggi |
| Family | Beberapa orang tua atau anggota | Lebih banyak anggota, pendamping, dan riwayat |
| Organization | Panti, yayasan, homecare | Banyak pengguna, peran, laporan, dan dukungan |

**[KEPUTUSAN K4]** SOS, alarm pengingat, aksesibilitas, dan kendali privasi selalu gratis. Fungsi keselamatan tidak dikunci ketika pembayaran gagal.

### 12.2 Komponen biaya

| Biaya | Dipengaruhi oleh |
|---|---|
| LLM dan suara | Lama percakapan |
| Analisis gambar | Jumlah foto |
| SMS dan pesan resmi | Jumlah SOS dan eskalasi |
| Server dan penyimpanan | Jumlah pengguna dan masa simpan |
| Dukungan pelanggan | Jumlah penyiapan yang bermasalah |

Biaya SMS untuk SOS ditanggung semua paket, sehingga harus dihitung sebelum harga diputuskan.

### 12.3 Validasi harga

1. Wawancara 15 keluarga tentang biaya dan cara menjaga orang tua saat ini.
2. Hitung biaya nyata per pengguna selama pilot.
3. Uji minat pada beberapa tingkat harga.
4. Periksa aturan pembayaran toko aplikasi yang berlaku sebelum langganan dijual.

### 12.4 Yang tidak akan dilakukan

Menjual data, menampilkan iklan, atau memakai data kesehatan pengguna untuk melatih model tanpa izin terpisah.

---

## 13. Product roadmap

Lama setiap fase belum dicantumkan karena jumlah tim belum diketahui. Fase berikutnya dimulai setelah gerbangnya terpenuhi.

### 13.1 Tahap pengerjaan

| Tahap | Hasil | Status |
|---|---|---|
| 1. PRD | Dokumen ini | Selesai |
| 2. Arsitektur sistem | Arsitektur, database, API, keamanan, spesifikasi AI | Versi pertama selesai |
| 3. UI/UX | Identitas, design token, komponen, rancangan layar | Versi pertama selesai, belum diuji pengguna |
| 4. Frontend | Web dan mobile | Web berjalan. Mobile belum diuji di ponsel nyata |
| 5. Backend | API, izin, notifikasi, audit | Berjalan |
| 6. AI Agent | Orkestrasi, alat, dan evaluasi | Berjalan. LLM menunggu API key |
| 7. Pengujian dan rilis | Uji, tinjauan keamanan, deployment | Uji otomatis selesai. Uji pengguna dan penetrasi belum |

### 13.2 Fase produk

| Fase | Isi | Gerbang untuk lanjut |
|---|---|---|
| 1. Pengingat dan SOS | Lihat [bagian 10](#10-mvp-scope) | Target pengingat dan SOS tercapai di pilot, tanpa status palsu |
| 2. Mata kedua | OCR, benda, suasana, navigasi suara | Hasil uji AI diterima bersama pengguna tunanetra |
| 3. Pemantauan | Perangkat, tidak ada aktivitas, alur notifikasi | Kajian regulasi selesai, alarm palsu dapat diterima |
| 4. Skala | Personalisasi, organisasi, analitik, langganan | Pengguna bertahan dan biaya per pengguna diketahui |

---

## 14. Keputusan yang dibutuhkan

Bila belum ada jawaban, Tahap 2 memakai kolom rekomendasi.

| # | Pertanyaan | Rekomendasi | Alasan |
|---|---|---|---|
| K1 | Rilis di Android dulu atau bersamaan dengan iOS? | Android dulu | Pengujian alarm dan SOS lebih terfokus |
| K2 | Flutter atau React Native? | **Dipilih: React Native (Expo)** | Satu bahasa dengan website dan dapat diperiksa serta dibundel di lingkungan pengembangan yang tersedia. Alarm dan TalkBack masih harus dibuktikan di ponsel nyata |
| K3 | Semua agent memakai LLM sejak awal? | Tidak, hanya asisten | Lebih aman, murah, dan mudah diuji |
| K4 | Apakah SOS selalu gratis? | Ya | Fungsi keselamatan tidak boleh terkunci |
| K5 | Jalur SOS selain notifikasi aplikasi? | SMS lewat server | Dapat menjangkau kontak tanpa aplikasi atau internet |
| K6 | Setuju dengan masa simpan data? | Ya, sebagai awal | Menyimpan sesedikit mungkin, lalu ditinjau ahli hukum |
| K7 | Bahan visual NEXA SAFETY | Kirim logo atau tangkapan layar | Diperlukan agar Tahap 3 benar-benar konsisten |

---

## Lampiran A: risiko

| Risiko | Dampak | Pencegahan |
|---|---|---|
| SOS tidak sampai | Sangat tinggi | Banyak jalur, bukti pengiriman, telepon langsung, uji berkala |
| Pengguna terlalu percaya pada kamera | Sangat tinggi | Menyebut keraguan, tanpa jarak, penjelasan batas saat penyiapan |
| Alarm dimatikan sistem ponsel | Tinggi | Pemeriksaan izin, uji di banyak merek |
| AI memberi saran medis | Tinggi | Aturan penolakan, set uji, audit |
| Keluarga memakai aplikasi untuk mengawasi berlebihan | Tinggi | Izin oleh pengguna, layar siapa melihat, pencabutan mudah |
| Termasuk alat kesehatan | Tinggi | Kajian sebelum Fase 3, klaim pemasaran dijaga |
| Data kesehatan bocor | Tinggi | Data minimal, enkripsi, uji penetrasi, prosedur insiden |
| Keluarga lelah menerima notifikasi | Sedang | Ringkasan dan batas notifikasi, SOS dibedakan |
| Biaya AI melebihi pendapatan | Sedang | Batas pemakaian, pemantauan biaya |

## Lampiran B: sumber

Diakses 27 Desember 2026. Sebagian data BPS dikutip melalui media dan perlu dicocokkan dengan publikasi aslinya sebelum dipakai untuk presentasi investor.

| Kode | Sumber |
|---|---|
| S1 | [CNBC Indonesia, hasil SUPAS 2025 BPS](https://www.cnbcindonesia.com/news/20260505124043-4-732367/indonesia-masuk-fase-aging-population-yogyakarta-yang-tertinggi/amp) |
| S2 | [RRI, jumlah lansia menurut BPS](https://rri.co.id/bandar-lampung/berita-lain/2486908/bps-indonesia-resmi-masuki-kategori-aging-population) |
| S3 | [GoodStats, akses internet dan ponsel lansia, data BPS](https://data.goodstats.id/statistic/akses-internet-lansia-terus-meningkat-capai-34-pada-2025-FxJIB) |
| S4 | [GoodStats, angka kesakitan lansia, data BPS](https://goodstats.id/article/jumlah-lansia-sakit-di-indonesia-meningkat-pada-2025-Uc96z) |
| S5 | [GoodStats, Potret Penyandang Disabilitas, data BPS](https://goodstats.id/article/10-provinsi-dengan-persentase-penduduk-disabilitas-intelektual-tertinggi-lj6HR) |
| S6 | [Metro TV News, penerapan layanan 112, September 2026](https://www.metrotvnews.com/read/kWDCz0X8-implementasi-nomor-darurat-112-diperkuat) |
| S7 | [Android Developers, exact alarm di Android 14](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms) |
| S8 | [Google Play, kebijakan izin SMS](https://support.google.com/googleplay/android-developer/answer/9047303) |
| S9 | [JDIH Kemenkeu, UU No. 27 Tahun 2022](https://jdih.kemenkeu.go.id/download/46c17b53-4a45-411c-9b76-c6799e5769fc/UU_Nomor_27_Tahun_2022%20Perlindungan%20Data%20Pribadi.pdf) |
| S10 | [Pasal.id, ringkasan UU No. 27 Tahun 2022](https://pasal.id/peraturan/uu/uu-no-27-tahun-2022) |
| S11 | [RegulaSIP, Kepmenkes HK.01.07/MENKES/951/2026](https://regulasip.id/ebooks/pedoman-izin-edar-alat-kesehatan-berbasis-perangkat-lunak) |
| S12 | [SIP Law Firm, penjelasan Kepmenkes 951/2026](https://siplawfirm.id/id/publikasi/alat-kesehatan-berbasis-software-kepmenkes-951-2026) |

## Lampiran C: istilah

| Istilah | Arti sederhana |
|---|---|
| Agent | Bagian AI yang boleh melakukan tugas tertentu |
| Audit log | Catatan siapa melakukan apa dan kapan |
| Eskalasi | Mencoba kontak atau jalur berikutnya |
| LLM | Model AI yang memahami dan menyusun bahasa |
| MFA | Masuk dengan dua bukti, misalnya kata sandi dan kode |
| OCR | Mengubah tulisan di gambar menjadi teks |
| Pembaca layar | Fitur ponsel yang membacakan isi layar |
| Pilot | Uji coba terbatas dengan pengguna nyata |
| p95 | 95 dari 100 permintaan lebih cepat dari angka ini |

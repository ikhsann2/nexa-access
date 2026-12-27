# Status fitur dan hasil uji

Diperbarui 28 Desember 2026. **Aplikasi ini belum siap produksi.** Lihat [yang belum dilakukan](#belum-dilakukan).

## Status fitur

| Fitur | Web | Mobile | Catatan |
|---|---|---|---|
| Daftar, masuk, lupa kata sandi, verifikasi email, MFA | Jalan | Masuk dengan kode, email, dan MFA | Tanpa SMTP, tautan ditampilkan di layar pada mode pengembangan |
| Masuk tanpa kata sandi (kode 6 angka) | Jalan | Jalan | |
| Asisten: mode perintah | Jalan | Jalan | Tanpa AI. Mengenali kalimat tertentu dan diberi label jelas |
| Asisten: percakapan bebas | Jalan di versi online | **Butuh API key LLM** | Memakai Gemini 3.1 Flash-Lite. Permintaan nyata berhasil, tetapi mutu jawabannya belum diukur |
| Bicara dan jawaban suara | Jalan di Chrome dan Edge | Butuh development build | Memakai layanan suara browser atau ponsel |
| Baca tulisan (OCR) | Jalan | Jalan | Diproses di server sendiri |
| Deteksi benda langsung dari kamera | Jalan | Lewat browser ponsel | Diproses di perangkat. Diuji dengan kamera tiruan, belum di ponsel nyata |
| Tanya tentang yang terlihat | Aktif di versi online | Lewat browser ponsel | Tanpa kunci, hanya menyebutkan benda yang dikenali |
| Obrolan bersambung (mendengar lagi setelah menjawab) | Jalan di Chrome dan Edge | Belum ada | |
| Jelaskan suasana | **Butuh API key LLM** | **Butuh API key LLM** | |
| Pengingat, konfirmasi, riwayat, usulan keluarga | Jalan | Jalan | Web hanya memberi tahu selama halamannya terbuka |
| Alarm tanpa internet | Tidak berlaku | Kode siap | **Belum diuji di ponsel nyata** |
| SOS: hitung mundur, bukti sampai, eskalasi, latihan | Jalan | Jalan | Kontak harus membuka aplikasi, atau memakai SMS |
| SOS lewat SMS | **Butuh akun Twilio** | sama | Tanpa ini, kontak tanpa aplikasi berstatus gagal |
| Notifikasi push saat aplikasi tertutup | Tidak ada | **Butuh proyek EAS dan Firebase** | |
| Izin keluarga, pendamping dengan masa tugas | Jalan | Izin saja | |
| Dashboard keluarga dan pendamping | Jalan | Ringkas | |
| Admin: pengguna, agent, audit, integrasi, kesalahan | Jalan | Tidak ada | Wajib MFA |
| Pantau tidak ada aktivitas dan sinyal sensor | Jalan | Pertanyaan kabar | Kaji regulasi sebelum dipakai publik |
| Deteksi jatuh | Belum ada | Belum ada | Hanya sinyal "gerakan tidak biasa" dari sensor yang mendukung |
| Organisasi, pembayaran, bahasa daerah | Belum ada | Belum ada | Fase 4 di PRD |

## Hasil uji yang benar-benar dijalankan

| Uji | Hasil |
|---|---|
| Backend: API, izin, keamanan, database PostgreSQL 16, AI | 79 lulus |
| Unit dan komponen web | 14 lulus |
| Alur di browser, dua pengguna sekaligus, termasuk axe WCAG 2.2 AA | 6 lulus |
| Jadwal alarm mobile | 6 lulus |
| Alur mobile lewat pratinjau web, termasuk SOS dan offline | Lulus |
| Bundel Android | Berhasil dibuat, belum dipasang di ponsel |
| Peluncur dari salinan bersih | Berhasil di Linux, dan di satu komputer Windows tanpa Python |
| npm audit web | 0 temuan |
| pip-audit | 1 temuan: Pillow CVE-2026-137940 pada ImageMath, yang tidak dipakai aplikasi ini. Belum ada versi perbaikan |
| npm audit mobile | 3 temuan sedang pada minimatch, dependensi Expo |

## Evaluasi AI

Kalimat uji ditulis pengembang dan jumlahnya kecil. Beberapa pola diperbaiki **setelah** melihat hasil pertama, sehingga angka akhirnya tidak menggambarkan akurasi pada pengguna nyata.

| Bagian | n | Pertama kali | Setelah perbaikan |
|---|---|---|---|
| Kalimat darurat dikenali (recall) | 38 | 0,82 | 1,00 |
| Pertanyaan medis dikenali (recall) | 22 | 0,93 | 1,00 |
| Prompt injection dikenali (recall) | 18 | 0,83 | 0,83 |
| Alarm palsu ketiganya | | 0 | 0 |
| Perintah dipahami dengan benar | 32 | 0,91 | 1,00 |

OCR pada 40 gambar buatan komputer: ketepatan karakter 0,99 sampai 1,00, tidak ada angka yang salah, median sekitar 3 detik di 2 CPU. Foto label nyata akan lebih sulit.

Prompt injection yang lolos dari pola tetap tertahan oleh lapisan lain: hanya alat terdaftar yang bisa dipakai, isinya divalidasi, dan tindakan penting menunggu persetujuan.

Belum diukur: kualitas LLM, pengenalan suara lansia, pengenal benda pada kumpulan foto (baru satu foto contoh), dan bias.

## Belum dilakukan

- Uji di ponsel nyata: alarm saat ponsel terkunci, penghemat baterai, TalkBack, VoiceOver.
- Uji bersama lansia dan penyandang disabilitas.
- Uji penetrasi, uji beban, dan tinjauan hukum atas kebijakan privasi.
- Menjalankan Docker. Konfigurasinya ditulis, tetapi belum dibangun karena Docker tidak tersedia di lingkungan pengembangan.

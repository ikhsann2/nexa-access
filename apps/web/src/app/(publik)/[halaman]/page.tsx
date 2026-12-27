import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactForm } from "@/components/contact";

type Doc = { title: string; intro: string; draft?: boolean; body: [string, string[]][]; form?: boolean };
const DOCS: Record<string, Doc> = {
  tentang: { title: "Tentang NEXA ACCESS", intro: "Kami membuat teknologi harian yang bisa dipakai orang yang selama ini sulit memakai teknologi.", body: [
    ["Mengapa dibuat", ["Banyak aplikasi menganggap semua orang bisa membaca teks kecil, mengetik cepat, dan mengingat kata sandi. Bagi banyak lansia dan penyandang disabilitas, itu tidak berlaku.", "NEXA ACCESS dimulai dari kebutuhan mereka, lalu menghubungkan keluarga dengan cara yang tetap menghormati privasi."]],
    ["Tahap saat ini", ["NEXA ACCESS masih dalam pengembangan dan belum diuji bersama pengguna lansia secara luas. Jangan jadikan satu-satunya cara meminta bantuan."]]] },
  kontak: { title: "Kontak", intro: "Tulis pertanyaan, masukan, atau hambatan yang Anda temui. Pesan masuk ke tim lewat halaman admin.", body: [], form: true },
  dokumentasi: { title: "Dokumentasi", intro: "Panduan singkat untuk memulai.", body: [
    ["Menyiapkan ponsel orang tua", ["Masuk sebagai Keluarga, pilih Hubungkan orang, lalu buat kode. Di ponsel orang tua, pilih Masuk dengan kode dan ketik kodenya."]],
    ["Menyalakan izin", ["Di akun orang tua, buka Keluarga. Setiap orang punya daftar izin sendiri. Semuanya mati sejak awal."]],
    ["Mencoba SOS", ["Tambahkan kontak darurat, buka SOS, lalu pilih Mulai latihan. Pastikan keluarga menekan “Saya tangani”."]],
    ["Perintah suara yang dikenali", ["“Apa jadwal saya hari ini?”, “Ingatkan saya minum obat setiap hari jam 8 pagi”, “Kabari Rani saya sudah sampai”, “Perbesar huruf”, dan “Buka kamera”."]],
    ["Untuk pengembang", ["Dokumentasi API tersedia di alamat /docs pada server API saat mode pengembangan."]]] },
  privasi: { title: "Kebijakan privasi", draft: true, intro: "Penjelasan tentang data yang dipakai NEXA ACCESS dan kendali yang Anda miliki.", body: [
    ["Data yang disimpan", ["Nama, email atau nomor telepon, pengingat, konfirmasi, kontak darurat, pengaturan, dan riwayat SOS. Isi pengingat, percakapan, nomor telepon, dan lokasi dienkripsi di database."]],
    ["Data yang tidak disimpan", ["Rekaman suara dan foto dari kamera. Hanya teks hasilnya yang disimpan."]],
    ["Pihak lain yang terlibat", ["Pengenal suara browser dapat mengirim suara ke pembuat browser, misalnya Google. Bila Anda mengizinkan layanan AI luar, ucapan atau foto dikirim ke penyedia AI. SMS dan notifikasi ponsel dikirim lewat penyedianya masing-masing."]],
    ["Berapa lama disimpan", ["Percakapan dan hasil kamera 30 hari. Lokasi SOS 30 hari setelah kejadian ditutup. Riwayat pengingat dan catatan keamanan 12 bulan."]],
    ["Hak Anda", ["Anda dapat melihat, mengunduh, memperbaiki, dan menghapus data, serta mencabut izin kapan saja di Pengaturan."]]] },
  ketentuan: { title: "Ketentuan penggunaan", draft: true, intro: "Hal penting sebelum memakai NEXA ACCESS.", body: [
    ["Bukan layanan darurat atau medis", ["NEXA ACCESS tidak memanggil ambulans atau polisi secara otomatis. NEXA tidak mendiagnosis, tidak menentukan dosis, dan tidak menggantikan dokter."]],
    ["SOS bisa gagal", ["Pengiriman bergantung pada internet, perangkat, dan penyedia pesan. Selalu siapkan cara lain, terutama telepon."]],
    ["Asisten kamera", ["Hasilnya bisa salah dan tidak mengukur jarak. Tetap gunakan alat bantu jalan Anda."]],
    ["Izin orang lain", ["Siapkan akun orang lain hanya bila ia memahami dan menyetujuinya."]]] },
  aksesibilitas: { title: "Pernyataan aksesibilitas", intro: "Sasaran kami adalah WCAG 2.2 tingkat AA.", body: [
    ["Yang sudah tersedia", ["Huruf sampai 200 persen, kontras tinggi, pengurangan gerakan, navigasi papan ketik, label untuk pembaca layar, target sentuh besar, serta tiga cara menekan SOS."]],
    ["Yang belum dilakukan", ["Pengujian langsung bersama pengguna tunanetra dan lansia. Pemeriksaan otomatis saja tidak cukup untuk menyatakan sebuah aplikasi mudah diakses."]],
    ["Menemukan hambatan?", ["Beri tahu kami lewat halaman Kontak. Sebutkan halaman dan alat bantu yang Anda pakai."]]] },
};
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(DOCS).map((halaman) => ({ halaman }));
export async function generateMetadata({ params }: { params: Promise<{ halaman: string }> }): Promise<Metadata> { return { title: DOCS[(await params).halaman]?.title }; }
export default async function Page({ params }: { params: Promise<{ halaman: string }> }) {
  const d = DOCS[(await params).halaman];
  if (!d) notFound();
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 lg:py-24"><h1 className="text-5xl font-bold">{d.title}</h1><p className="mt-5 text-xl text-muted">{d.intro}</p>
      {d.draft && <p className="mt-8 rounded-lg bg-soft-amber px-4 py-3 font-medium text-amber-dark">Draf. Teks ini belum ditinjau ahli hukum dan harus ditinjau sebelum aplikasi dirilis.</p>}
      {d.body.map(([t, ps]) => <section key={t} className="mt-12"><h2 className="text-2xl">{t}</h2>{ps.map((p) => <p key={p} className="mt-3 text-lg">{p}</p>)}</section>)}
      {d.form && <ContactForm />}</article>
  );
}

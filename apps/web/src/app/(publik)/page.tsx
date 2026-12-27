import { Hero, Pricing, SosStory, TextDemo } from "@/components/landing";
import { LinkButton } from "@/components/ui";

const wrap = "mx-auto max-w-7xl px-5", h2 = "max-w-[18ch] text-[clamp(2rem,4vw,3.25rem)] font-bold tracking-[-.035em]";
const FEATURES = [
  ["Asisten suara", "Tanyakan jadwal, buat pengingat, atau kabari keluarga dengan berbicara. Tindakan penting selalu meminta persetujuan dulu."],
  ["Asisten kamera", "Membacakan tulisan pada label dan surat, serta mengenali benda. Bila kurang yakin, NEXA mengatakannya."],
  ["Pengingat harian", "Obat, minum, kegiatan, dan jadwal kontrol. Teks obat disimpan persis seperti yang Anda tulis."],
  ["Pantauan keselamatan", "Menanyakan kabar Anda saat ada sinyal yang tidak biasa. Keluarga baru dikabari bila Anda mengizinkan."],
];
const HELPS = [
  ["Lansia", "Tombol besar, kalimat pendek, dan masuk tanpa kata sandi."], ["Tunanetra", "Setiap halaman dirancang untuk pembaca layar. Tulisan dan benda dibacakan."],
  ["Disabilitas motorik", "Perintah suara, dan SOS yang bisa ditekan sekali, dua kali, atau ditahan."], ["Keluarga dan pendamping", "Satu layar untuk hal yang dibagikan, dengan akses yang bisa berakhir otomatis."],
];
const PRIVACY = [["Kamera dan mikrofon mati sampai Anda menekan tombolnya.", "Tandanya selalu terlihat saat menyala."], ["Foto dan rekaman suara tidak disimpan.", "Pengenalan benda bahkan berjalan di perangkat Anda sendiri."], ["Keluarga tidak otomatis melihat apa pun.", "Anda menyalakan izinnya satu per satu, dan bisa mencabutnya kapan saja."], ["Data Anda bisa diunduh dan dihapus.", "Langsung dari Pengaturan, tanpa meminta kepada siapa pun."]];

export default function Page() {
  return (
    <>
      <Hero />
      <section id="fitur" className="border-t border-line bg-surface py-20 lg:py-28"><div className={wrap}>
        <h2 className={h2}>Bantuan yang bekerja di hari biasa</h2>
        <div className="mt-14 grid gap-x-16 md:grid-cols-2">{FEATURES.map(([t, d]) => <div key={t} className="border-t-2 border-navy py-7"><h3 className="text-2xl">{t}</h3><p className="mt-2 max-w-[48ch] text-lg text-muted">{d}</p></div>)}</div>
      </div></section>
      <section className="py-20 lg:py-28"><div className={`${wrap} grid items-center gap-12 lg:grid-cols-2 lg:gap-20`}>
        <div><h2 className={h2}>SOS yang jujur tentang apa yang terjadi</h2><p className="mt-6 max-w-[50ch] text-lg">Saat keadaan darurat, tulisan “terkirim” yang keliru bisa berbahaya. NEXA hanya menulis “sampai” setelah ada bukti dari perangkat penerima atau penyedia pesan.</p><p className="mt-4 max-w-[50ch] text-lg">Tombol telepon selalu tampil, dan SOS tidak bergantung pada AI.</p></div><SosStory />
      </div></section>
      <section id="cara-kerja" className="border-t border-line bg-surface py-20 lg:py-28"><div className={wrap}>
        <h2 className={h2}>Keluarga menyiapkan, Anda yang memutuskan</h2>
        <ol className="mt-14 grid gap-10 md:grid-cols-3">{[["Buat akun keluarga", "Anak atau kerabat mendaftar dan mendapat kode 6 angka."], ["Masukkan kode di ponsel orang tua", "Tidak perlu email atau kata sandi."], ["Pilih izin dan coba SOS", "Orang tua menentukan apa yang boleh dilihat, lalu bersama-sama menjalankan latihan SOS."]].map(([t, d], i) => <li key={t}><span aria-hidden className="text-5xl font-bold tracking-tight text-blue">{i + 1}</span><h3 className="mt-3 text-2xl">{t}</h3><p className="mt-2 text-lg text-muted">{d}</p></li>)}</ol>
      </div></section>
      <section className="py-20 lg:py-28"><div className={`${wrap} grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-20`}>
        <div><h2 className={h2}>Menyesuaikan diri dengan Anda</h2><dl className="mt-10 grid gap-7">{HELPS.map(([t, d]) => <div key={t}><dt className="text-xl font-bold text-navy">{t}</dt><dd className="mt-1 text-lg text-muted">{d}</dd></div>)}</dl></div><div className="self-center"><TextDemo /></div>
      </div></section>
      <section id="privasi" className="on-dark bg-[#172b4d] py-20 text-white lg:py-28"><div className={wrap}><h2 className={h2} style={{ color: "#fff" }}>Membantu tanpa mengawasi</h2><ul className="mt-12 grid gap-x-16 gap-y-9 md:grid-cols-2">{PRIVACY.map(([t, d]) => <li key={t}><p className="text-xl font-bold">{t}</p><p className="mt-1.5 text-lg text-[#c9d4e5]">{d}</p></li>)}</ul></div></section>
      <section className="py-20 lg:py-28"><div className={`${wrap} grid gap-14 md:grid-cols-2 md:gap-20`}>
        <div id="keluarga"><h2 className="text-4xl font-bold">Untuk keluarga</h2><p className="mt-5 text-lg">Tahu saat dibutuhkan tanpa harus menelepon setiap jam. Usulkan pengingat, tanyakan kabar dengan satu tombol, dan terima SOS langsung di layar Anda.</p><LinkButton className="mt-7" href="/daftar">Siapkan untuk orang tua</LinkButton></div>
        <div id="organisasi"><h2 className="text-4xl font-bold">Untuk organisasi</h2><p className="mt-5 text-lg">Pendamping dapat melihat jadwal gabungan semua orang yang didampingi. Fitur khusus panti dan homecare, seperti pengelolaan banyak petugas, masih dalam rencana.</p><LinkButton tone="secondary" className="mt-7" href="/kontak">Ceritakan kebutuhan Anda</LinkButton></div>
      </div></section>
      <section id="harga" className="border-t border-line bg-surface py-20 lg:py-28"><div className={wrap}><h2 className={h2}>Fungsi keselamatan selalu gratis</h2><p className="mb-12 mt-5 max-w-[60ch] text-lg text-muted">SOS, alarm pengingat, dan pengaturan aksesibilitas ada di semua paket. Harga paket lain ditetapkan setelah masa uji coba.</p><Pricing /></div></section>
    </>
  );
}

import { CaptureLedger } from "../components/CaptureLedger";

const WA_NUMBER = process.env.NEXT_PUBLIC_WA_PILOT ?? "6281234567890";
const waHref = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(
  "Halo Proppane — saya mau coba pilot untuk kos/properti.",
)}`;

export default function LandingPage() {
  return (
    <>
      <div className="page">
        <header className="site-header">
          <div className="brand">
            Prop<span>pane</span>
          </div>
          <a className="nav-cta" href={waHref}>
            Minta pilot
          </a>
        </header>

        <main>
          <section className="hero">
            <div className="hero-copy">
              <p className="fine" style={{ letterSpacing: "0.12em", textTransform: "uppercase" }}>
                Agen WhatsApp yang diam
              </p>
              <h1>
                Tangkap sewa &amp; lead. <em>Bukan</em> spam chat.
              </h1>
              <p className="lede">
                Proppane mengawasi chat kos/properti kamu, mencatat yang harus
                ditangkap, dan hanya memanggilmu saat ada keputusan — sewa
                tertunggak, lead panas, atau diskon yang tidak boleh dijawab
                mesin.
              </p>
              <div className="cta-row">
                <a className="btn btn-primary" href={waHref}>
                  Chat untuk minta pilot
                </a>
                <a className="btn btn-ghost" href="#cara-kerja">
                  Lihat cara kerja
                </a>
              </div>
              <p className="fine" style={{ marginTop: "0.9rem" }}>
                Mulai di mode observe: merekam, tidak mengirim.
              </p>
            </div>
            <CaptureLedger />
          </section>

          <section className="section" id="masalah">
            <h2>Chat rame. Duit yang hilang lebih rame.</h2>
            <p className="lead">
              Bot FAQ biasanya nambah notifikasi. Yang kamu butuh: tangkapan
              yang bisa diukur — sewa masuk, lead closing, kamar kembali
              bisa disewa.
            </p>
            <div className="grid-3">
              <article className="card">
                <h3>Sewa terlewat</h3>
                <p>
                  Reminder hilang di laut chat. Proppane menandai yang harus
                  ditagih menurut aturan yang kamu tulis.
                </p>
              </article>
              <article className="card">
                <h3>Lead dingin</h3>
                <p>
                  “Ada kamar?” tidak sempat dijawab. Agen kualifikasi singkat,
                  lalu serahkan ke kamu untuk closing.
                </p>
              </article>
              <article className="card">
                <h3>Diskon liar</h3>
                <p>
                  Permintaan potongan/refund selalu ke panel manusia. Tidak ada
                  potongan otomatis.
                </p>
              </article>
            </div>
          </section>

          <section className="section" id="cara-kerja">
            <h2>Cara kerja: dengar → aturan → kamu putuskan</h2>
            <p className="lead">
              Pola yang sama dengan agen proaktif yang tenang: bertindak hanya
              jika diminta atau aturan mengizinkan.
            </p>
            <div className="steps">
              <div className="step">
                <div className="step-id">01 dengar</div>
                <div>
                  <strong>WhatsApp masuk</strong>
                  <p>Hanya chat 1:1. Nomor diroster = penyewa; asing = lead.</p>
                </div>
              </div>
              <div className="step">
                <div className="step-id">02 aturan</div>
                <div>
                  <strong>SOP sewa · lead · maintenance</strong>
                  <p>
                    Mode observe dulu: mencatat “akan tangkap”. Auto hanya setelah
                    kamu review.
                  </p>
                </div>
              </div>
              <div className="step">
                <div className="step-id">03 putuskan</div>
                <div>
                  <strong>Panel pemilik</strong>
                  <p>
                    Setujui kirim, tandai lunas, atau lead booked. Meter naik
                    hanya dari hasil yang kamu konfirmasi.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="section" id="untuk-siapa">
            <h2>Untuk siapa</h2>
            <p className="lead">
              Pemilik kos / properti kecil dan agen yang sudah hidup di
              WhatsApp — bukan suite enterprise.
            </p>
            <div className="grid-3">
              <article className="card">
                <h3>15–75 kamar</h3>
                <p>Roster CSV cukup. Tidak perlu ganti jadi mini-PMS dulu.</p>
              </article>
              <article className="card">
                <h3>Operasi malam</h3>
                <p>Mau diam di grup, tapi tidak mau kehilangan DP atau sewa.</p>
              </article>
              <article className="card">
                <h3>Pilot berbayar</h3>
                <p>Install + tune SOP, lalu retainer pantau — bukan free AI unlimited.</p>
              </article>
            </div>
          </section>

          <section className="section">
            <div className="honest">
              <h2>Jujur dulu</h2>
              <ul>
                <li>Belum kirim template proaktif di luar jendela 24 jam WhatsApp.</li>
                <li>Setiap kirim masih butuh klik pemilik (bukan api-api sendiri).</li>
                <li>Produksi publik butuh auth panel + verifikasi signature webhook.</li>
                <li>Meter contoh di hero adalah ilustrasi — bukan janji pendapatan.</li>
              </ul>
            </div>
          </section>

          <section className="section closing" id="pilot">
            <h2>Coba pilot di nomor test kamu</h2>
            <p className="lead">
              Kita pasang observe, import roster, review seminggu. Kalau polanya
              benar, baru buka satu SOP ke auto.
            </p>
            <div className="cta-row">
              <a className="btn btn-primary" href={waHref}>
                WhatsApp — minta pilot
              </a>
              <a className="btn btn-ghost" href="https://github.com/kuntumseroja/proppane-udu">
                Lihat repo
              </a>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <span>Proppane · capture under rules</span>
          <span>Bahasa Indonesia · side product</span>
        </footer>
      </div>
    </>
  );
}

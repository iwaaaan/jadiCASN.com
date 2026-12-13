import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const SERVICES = [
  {
    icon: Clock,
    title: "Simulasi CAT 110 Soal",
    meta: "100 Menit • Timer Server",
    description:
      "Timer dikontrol langsung oleh server dan jawaban tersimpan otomatis di perangkat maupun server meski koneksi sempat terputus.",
  },
  {
    icon: Sparkles,
    title: "Kuis Harian SKD",
    meta: "Reset 00:00 WIB",
    description:
      "Latihan singkat setiap hari untuk menjaga ritme dan konsistensi penguasaan TWK, TIU, serta TKP di sela aktivitas.",
  },
  {
    icon: BookOpen,
    title: "Pembahasan Setiap Nomor",
    meta: "Kunci & Analisis",
    description:
      "Tinjau kunci jawaban terbaik, rincian bobot poin TKP (1–5), gambar atau tabel soal, serta filter soal yang masih salah.",
  },
  {
    icon: Award,
    title: "Peringkat Nasional BKN",
    meta: "Tie-Breaker Resmi",
    description:
      "Percobaan pertama dihitung ke papan peringkat global: Lulus PG → Skor Total → TKP → TIU → TWK → Waktu Selesai.",
  },
];

const SUBTESTS = [
  {
    code: "TWK",
    name: "Tes Wawasan Kebangsaan",
    meta: "30 soal • Benar +5, Salah/Kosong 0",
    image: "/assets/images/bali-ulundanu.jpg",
    imageAlt: "Pura Ulun Danu Beratan di Danau Bratan, Bali",
    description:
      "Mengukur penguasaan pilar kebangsaan, bela negara, dan integritas melalui studi kasus penalaran.",
  },
  {
    code: "TIU",
    name: "Tes Intelegensi Umum",
    meta: "35 soal • Benar +5, Salah/Kosong 0",
    image: "/assets/images/bali-jatiluwih.jpg",
    imageAlt: "Terasering persawahan Jatiluwih di Bali pada pagi hari",
    description:
      "Melatih ketepatan verbal, numerik, silogisme, serta analisis figural dan tabel secara cepat.",
  },
  {
    code: "TKP",
    name: "Tes Karakteristik Pribadi",
    meta: "45 soal • Bobot bertingkat 1–5",
    image: "/assets/images/bali-uluwatu.jpg",
    imageAlt: "Tebing kapur dan laut biru Uluwatu, Bali",
    description:
      "Menilai pelayanan publik, jejaring kerja, sosial budaya, TIK, dan profesionalisme dengan rincian poin di setiap opsi.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Pahami Pola Soal di Materi HOTS",
    description:
      "Baca ringkasan konsep inti dan strategi manajemen waktu sebelum masuk ke paket simulasi penuh.",
  },
  {
    step: "02",
    title: "Uji Ritme Lewat Kuis Harian & Tryout CAT",
    description:
      "Kerjakan Kuis Harian sebagai pemanasan, lalu uji ketahanan fokus pada paket Tryout CAT 110 soal.",
  },
  {
    step: "03",
    title: "Evaluasi & Ulangi (Re-Test) Tanpa Batas",
    description:
      "Cek subtes yang belum memenuhi Passing Grade, pelajari pembahasannya, lalu ulangi latihan kapan saja untuk memperbaiki skor.",
  },
];

const FAQS = [
  {
    q: "Apakah seluruh paket tryout dan pembahasannya bisa langsung diakses?",
    a: "Ya. Setelah masuk ke akun, seluruh paket tryout CAT, materi HOTS, pembahasan setiap nomor, dan latihan re-test langsung tersedia.",
  },
  {
    q: "Apakah saya bisa mengulang paket tryout yang sudah dikerjakan?",
    a: "Bisa. Percobaan pertama dicatat sebagai skor resmi pada Peringkat Nasional, sementara percobaan berikutnya tercatat sebagai Latihan Mandiri (Re-Test) di riwayat Anda.",
  },
  {
    q: "Bagaimana jika koneksi internet terputus saat sedang ujian CAT?",
    a: "Jawaban Anda disimpan otomatis ke perangkat dan disinkronkan berkala ke server. Saat jaringan kembali, progres tetap aman dan bisa langsung diselesaikan.",
  },
];

export function LandingPage() {
  return (
    <div className="flex flex-col gap-10 py-2 sm:py-4">
      {/* 1. Hero Banner Portal dengan Lanskap Bali (1 entrance animation) */}
      <section className="relative overflow-hidden rounded-xl border border-border bg-invert text-white animate-in fade-in slide-in-from-bottom-2 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
        <img
          src="/assets/images/bali-jatiluwih.jpg"
          alt="Pemandangan terasering sawah Jatiluwih di Bali saat matahari terbit"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/30"
        />

        <div className="relative z-10 flex min-h-80 flex-col justify-end gap-4 p-6 sm:min-h-96 sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="invert">Portal Simulasi CAT SKD • Standar BKN</Badge>
          </div>
          <h1 className="max-w-3xl font-heading text-2xl font-semibold tracking-tight text-white sm:text-4xl">
            Latihan &amp; Simulasi CAT SKD CPNS Berstandar BKN, Terarah dan Terukur.
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            Biasakan diri dengan ritme ujian 110 soal dalam 100 menit, pelajari pembahasan lengkap
            setiap nomor, dan ukur posisi Anda di Peringkat Nasional.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button nativeButton={false} size="lg" render={<a href="#/login" />}>
              Masuk &amp; Mulai Latihan
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="border-white/30 bg-black/30 text-white hover:bg-black/50 hover:text-white"
              onClick={() => {
                const reduced =
                  typeof window !== "undefined" &&
                  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                document
                  .getElementById("layanan-utama")
                  ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
              }}
            >
              Jelajahi Layanan
            </Button>
          </div>
        </div>
      </section>

      {/* 2. Layanan Utama Portal */}
      <section id="layanan-utama" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
            Layanan Latihan Terpadu
          </h2>
          <p className="text-sm text-muted-foreground">
            Dirancang menyerupai alur ujian CAT BKN agar Anda terbiasa mengelola waktu dan ketelitian
            sejak latihan.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.title}
                size="sm"
                className="transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <CardHeader className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex size-8 items-center justify-center rounded-lg border border-primary/15 bg-primary/10 text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                    <Badge variant="outline">{item.meta}</Badge>
                  </div>
                  <CardTitle>{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. Rincian Subtes SKD dengan Galeri Foto Bali */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
            Cakupan Subtes SKD Resmi
          </h2>
          <p className="text-sm text-muted-foreground">
            Pantau kesiapan Anda pada ketiga komponen penilaian SKD langsung dari dasbor.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {SUBTESTS.map((sub) => (
            <Card key={sub.code} className="group pt-0">
              <div className="aspect-video w-full overflow-hidden rounded-t-xl border-b border-border bg-muted">
                <img
                  src={sub.image}
                  alt={sub.imageAlt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
              </div>
              <CardHeader>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="primary-light">{sub.code}</Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">{sub.meta}</span>
                </div>
                <CardTitle>{sub.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">{sub.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* 4. Cara Belajar 3 Langkah */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
            Alur Persiapan 3 Langkah
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.step}>
              <CardHeader>
                <div className="mb-1">
                  <Badge variant="primary-light" className="tabular-nums">
                    Langkah {s.step}
                  </Badge>
                </div>
                <CardTitle>{s.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* 5. FAQ */}
      <section aria-labelledby="faq-heading">
        <Frame>
          <FrameHeader>
            <FrameTitle id="faq-heading">Pertanyaan Umum</FrameTitle>
          </FrameHeader>
          <FramePanel>
            <div className="flex flex-col divide-y divide-border">
              {FAQS.map((faq) => (
                <div key={faq.q} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start gap-2 text-sm font-medium text-foreground">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span>{faq.q}</span>
                  </div>
                  <p className="pl-6 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
                </div>
              ))}
            </div>
          </FramePanel>
        </Frame>
      </section>

      {/* 6. Closing CTA */}
      <section>
        <Card>
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ClipboardList className="size-3.5" aria-hidden="true" />
                <span>Simulasi CAT SKD CPNS</span>
              </div>
              <CardTitle>Siap Mengukur Skor SKD Anda Hari Ini?</CardTitle>
              <CardDescription>
                Masuk ke akun Anda untuk memulai Kuis Harian atau memilih paket Tryout CAT 110 soal.
              </CardDescription>
            </div>
            <Button nativeButton={false} size="lg" className="shrink-0" render={<a href="#/login" />}>
              Masuk ke jadiCASN
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </CardHeader>
        </Card>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          <span>jadicasn.com — Latihan &amp; Simulasi CAT SKD CPNS</span>
        </div>
        <span>Platform Persiapan SKD CPNS</span>
      </footer>
    </div>
  );
}

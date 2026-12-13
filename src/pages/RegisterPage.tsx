import { useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, setAuthSession } from "@/lib/api";
import type { AuthResponse, User } from "@/types/api";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const HIGHLIGHTS = [
  "Simulasi CAT 110 soal (100 menit) dengan timer otoritatif server",
  "Kuis Harian SKD & pembahasan lengkap di setiap nomor soal",
  "Peringkat Nasional resmi dengan urutan tie-breaker BKN",
];

export function RegisterPage({
  onSuccess,
}: {
  onSuccess: (user: User) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [targetInstansi, setTargetInstansi] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest<AuthResponse>("/auth/register", {
        method: "POST",
        body: {
          name: name.trim(),
          email: email.trim(),
          target_instansi: targetInstansi.trim(),
          password,
        },
      });
      setAuthSession(data.token, data.user);
      toast.success("Akun berhasil dibuat. Selamat berlatih!");
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pendaftaran gagal. Periksa kembali isian Anda.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Kolom Kiri: Panel Identitas & Ringkasan Platform (Desktop) */}
      <aside className="hidden flex-col justify-between bg-invert p-10 text-invert-foreground lg:flex xl:p-14">
        <div>
          <a
            href="#/"
            className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-invert-foreground"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-background text-xs font-bold text-foreground">
              JC
            </span>
            <span className="text-base">
              jadi<span className="text-red-400">CASN</span>
            </span>
          </a>
        </div>

        <div className="flex max-w-md flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="font-heading text-2xl font-semibold tracking-tight">
              Persiapan SKD CPNS yang Terarah dan Terukur.
            </p>
            <p className="text-sm leading-relaxed text-invert-foreground/75">
              Buat akun peserta untuk menyimpan riwayat tryout, memantau progres materi HOTS, dan
              mengikuti pemeringkatan nasional.
            </p>
          </div>

          <ul className="flex flex-col gap-3 text-sm text-invert-foreground/85">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-invert-foreground/70"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="text-xs text-invert-foreground/60">
          jadicasn.com — Platform Simulasi CAT SKD CPNS
        </div>
      </aside>

      {/* Kolom Kanan: Form Register Clean Tanpa Card */}
      <main className="flex flex-col justify-center bg-background px-6 py-12 sm:px-12">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
          <div className="flex items-center justify-between">
            <a
              href="#/"
              className="inline-flex items-center gap-2 font-semibold tracking-tight text-foreground lg:hidden"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                JC
              </span>
              <span className="text-sm">
                jadi<span className="text-red-600 dark:text-red-400">CASN</span>
              </span>
            </a>

            <a
              href="#/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground motion-reduce:transition-none"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Kembali ke Beranda
            </a>
          </div>

          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              Buat Akun Peserta
            </h1>
            <p className="text-sm text-muted-foreground">
              Akses seluruh paket tryout CAT, pembahasan lengkap, dan peringkat nasional.
            </p>
          </div>

          <GoogleSignInButton label="Daftar dengan Google" />

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reg-name">Nama Lengkap</Label>
              <Input
                id="reg-name"
                type="text"
                required
                placeholder="Nama tampilan di peringkat"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reg-email">Email</Label>
              <Input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                placeholder="nama@contoh.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reg-instansi">Target Instansi (Opsional)</Label>
              <Input
                id="reg-instansi"
                type="text"
                placeholder="Contoh: Kemenkeu / Pemprov DKI"
                value={targetInstansi}
                onChange={(e) => setTargetInstansi(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reg-password">Password</Label>
              <div className="relative">
                <Input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  className="pr-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? (
                    <EyeOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>

            {error ? (
              <Alert variant="destructive" role="status" aria-live="polite">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" size="lg" className="mt-1 w-full" disabled={loading}>
              {loading ? "Mendaftarkan..." : "Buat Akun & Mulai Latihan"}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            Sudah punya akun?{" "}
            <a href="#/login" className="font-medium text-primary hover:underline">
              Masuk di sini
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}

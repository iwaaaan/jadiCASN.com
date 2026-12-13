import { useRef, useState } from "react";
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

export function LoginPage({
  onSuccess,
}: {
  onSuccess: (user: User) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPasswordStep, setShowPasswordStep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const passwordInputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!showPasswordStep) {
      setShowPasswordStep(true);
      requestAnimationFrame(() => passwordInputRef.current?.focus());
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      setAuthSession(data.token, data.user);
      toast.success(`Selamat datang kembali, ${data.user.name}!`);
      onSuccess(data.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Email atau password salah. Periksa kembali penulisan email Anda, lalu coba lagi."
      );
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
              Latih ketelitian, kecepatan waktu, dan pemahaman soal TWK, TIU, serta TKP dalam satu
              ruang simulasi berstandar BKN.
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

      {/* Kolom Kanan: Form Login Clean Tanpa Card */}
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
              Masuk ke jadiCASN
            </h1>
            <p className="text-sm text-muted-foreground">
              Masuk untuk mengakses riwayat tryout, progres materi, dan peringkat Anda.
            </p>
          </div>

          <GoogleSignInButton label="Masuk dengan Google" />

          <form id="login-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                placeholder="nama@contoh.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {showPasswordStep ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Input
                    ref={passwordInputRef}
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan password Anda"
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
            ) : null}

            {error ? (
              <Alert variant="destructive" role="status" aria-live="polite">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" size="lg" className="mt-1 w-full" disabled={loading}>
              {!showPasswordStep ? "Lanjutkan" : loading ? "Memeriksa akun..." : "Masuk"}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}

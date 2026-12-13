import { useCallback, useEffect, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  History,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatDateID } from "@/lib/format";
import type { DashboardResponse, User } from "@/types/api";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

function SubtestRow({
  label,
  avgScore,
  passingGrade,
  readyPercent,
  maxVal,
}: {
  label: string;
  avgScore: number;
  passingGrade: number;
  readyPercent: number;
  maxVal: number;
}) {
  const passed = avgScore >= passingGrade;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          Rata-rata <strong className="text-foreground">{avgScore}</strong> / PG{" "}
          {passingGrade} (Maks {maxVal})
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Progress value={Math.min(100, Math.max(0, readyPercent))} className="flex-1" />
        <Badge variant={passed ? "success-light" : "outline"}>
          {passed ? "Memenuhi PG" : `${readyPercent}%`}
        </Badge>
      </div>
    </div>
  );
}

export function DashboardPage({
  user,
  onStartSlug,
}: {
  user: User;
  onStartSlug: (slug: string) => void;
}) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startingDaily, setStartingDaily] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<DashboardResponse>("/dashboard");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <RegionSkeleton rows={4} />
      </div>
    );
  }

  if (error || !data) {
    return <RegionError message={error || "Data tidak tersedia."} onRetry={load} />;
  }

  const dq = data.today_daily_quiz;

  async function handleStartDaily(slug: string) {
    setStartingDaily(true);
    try {
      await onStartSlug(slug);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memulai kuis harian.");
    } finally {
      setStartingDaily(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Primary Actions */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success-light">Akses Penuh Aktif</Badge>
              {user.target_instansi ? (
                <Badge variant="outline">Target: {user.target_instansi}</Badge>
              ) : null}
            </div>
            <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground">
              Halo, {user.name || "Pejuang CASN"}
            </h1>
            <CardDescription>
              Jaga ritme belajar dengan Kuis Harian, atau uji kesiapan lewat Simulasi CAT berstandar BKN.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dq?.active_attempt_uuid ? (
              <Button
                nativeButton={false}
                size="sm"
                render={<a href={`#/ujian/${dq.active_attempt_uuid}`} />}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Lanjutkan Kuis Hari Ini
              </Button>
            ) : dq?.last_completed_uuid ? (
              <Button
                nativeButton={false}
                size="sm"
                render={<a href={`#/pembahasan/${dq.last_completed_uuid}`} />}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Lihat Pembahasan (Skor {dq.official_score ?? 0})
              </Button>
            ) : dq ? (
              <Button
                type="button"
                size="sm"
                disabled={startingDaily}
                onClick={() => void handleStartDaily(dq.slug)}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                {startingDaily ? "Memulai..." : "Kerjakan Kuis Harian"}
              </Button>
            ) : (
              <Button
                nativeButton={false}
                size="sm"
                render={<a href="#/harian" />}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Buka Kuis Harian
              </Button>
            )}

            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href="#/drilling" />}
            >
              <BookOpen className="size-3.5" aria-hidden="true" />
              Drilling Soal
            </Button>

            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href="#/analisis" />}
            >
              <TrendingUp className="size-3.5" aria-hidden="true" />
              Analisis Belajar
            </Button>

            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href="#/cat" />}
            >
              <ClipboardList className="size-3.5" aria-hidden="true" />
              Pilih Paket Tryout
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Card size="sm" className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Total Sesi Selesai</span>
            <CheckCircle2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {data.total_completed}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {data.total_tryouts} Tryout CAT • {data.total_daily_quizzes} Kuis Harian
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Rata-Rata Skor CAT</span>
            <TrendingUp className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {data.avg_tryout_score}
            </div>
            <p className="text-xs text-muted-foreground">Dari skor maksimum 550</p>
          </CardContent>
        </Card>

        <Card size="sm" className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Skor CAT Tertinggi</span>
            <Award className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {data.highest_tryout_score}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {data.passed_count} sesi lulus ambang batas
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Progres Materi HOTS</span>
            <BookOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {data.material_percent}%
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {data.material_completed} / {data.material_total} topik selesai
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Analysis & Account Status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Kesiapan Subtes SKD (Tryout CAT)</CardTitle>
            <CardDescription>
              Perbandingan rata-rata skor subtes Anda terhadap Passing Grade resmi BKN
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <SubtestRow
              label="TWK (Tes Wawasan Kebangsaan)"
              avgScore={data.readiness_twk.avg_score}
              passingGrade={data.readiness_twk.passing_grade}
              readyPercent={data.readiness_twk.ready_percent}
              maxVal={150}
            />
            <SubtestRow
              label="TIU (Tes Intelegensi Umum)"
              avgScore={data.readiness_tiu.avg_score}
              passingGrade={data.readiness_tiu.passing_grade}
              readyPercent={data.readiness_tiu.ready_percent}
              maxVal={175}
            />
            <SubtestRow
              label="TKP (Tes Karakteristik Pribadi)"
              avgScore={data.readiness_tkp.avg_score}
              passingGrade={data.readiness_tkp.passing_grade}
              readyPercent={data.readiness_tkp.ready_percent}
              maxVal={225}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Status Akun</CardTitle>
              <CardDescription>Seluruh modul belajar terbuka</CardDescription>
            </div>
            <Badge variant="success-light">Aktif</Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li>• Kuota Kuis Harian &amp; Re-test tanpa batas</li>
              <li>• Pembahasan lengkap seluruh soal (1–110)</li>
              <li>• Peringkat Nasional berstandar tie-breaker BKN</li>
            </ul>
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              className="w-full"
              render={<a href="#/materi" />}
            >
              <BookOpen className="size-3.5" aria-hidden="true" />
              {data.material_completed > 0
                ? `Lanjutkan Materi (${data.material_completed}/${data.material_total})`
                : "Mulai Belajar Materi"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Attempts in a Frame */}
      <Frame>
        <FrameHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <FrameTitle>Riwayat Latihan Terbaru</FrameTitle>
            <FrameDescription>Ringkasan hasil pengerjaan terakhir Anda</FrameDescription>
          </div>
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={<a href="#/riwayat" />}
          >
            Semua Riwayat
          </Button>
        </FrameHeader>
        <FramePanel>
          {data.recent_attempts && data.recent_attempts.length > 0 ? (
            <div className="flex flex-col divide-y divide-border">
              {data.recent_attempts.map((a) => (
                <div
                  key={a.uuid}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground truncate">
                        {a.assessment_title}
                      </span>
                      <Badge variant={a.is_official_ranking ? "primary-light" : "outline"}>
                        {a.is_official_ranking ? "Resmi #1" : "Re-test"}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {a.mode === "daily_quiz" ? "Kuis Harian" : "Tryout CAT"} •{" "}
                      {formatDateID(a.completed_at)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">
                        {a.score_total}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          / {a.max_score}
                        </span>
                      </span>
                      <Badge variant={a.passed_pg ? "success-light" : "destructive-light"}>
                        {a.passed_pg ? "Lulus PG" : "Belum Lulus"}
                      </Badge>
                    </div>
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<a href={`#/pembahasan/${a.uuid}`} />}
                    >
                      Pembahasan
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <RegionEmpty
              icon={<History className="size-5" aria-hidden="true" />}
              title="Belum ada riwayat latihan"
              description="Mulai Kuis Harian atau Tryout CAT pertama Anda untuk melihat analisis skor."
              actionLabel="Mulai Tryout CAT"
              onAction={() => {
                window.location.hash = "#/cat";
              }}
            />
          )}
        </FramePanel>
      </Frame>
    </div>
  );
}

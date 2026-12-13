import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateID } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AnalyticsResponse, AnalyticsTrendPoint } from "@/types/api";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AnalyticsPageProps {
  onNavigate: (hash: string) => void;
}

const SCOPES = [
  { id: "all", label: "Semua Aktivitas" },
  { id: "cat_tryout", label: "Tryout CAT" },
  { id: "daily_quiz", label: "Kuis Harian" },
  { id: "drilling", label: "Drilling Soal" },
] as const;

function formatStudyDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return "0 mnt";
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}j ${mins}m`;
  }
  return `${Math.max(1, mins)} mnt`;
}

function modeLabel(mode: string): string {
  switch (mode) {
    case "cat_tryout":
      return "Tryout CAT";
    case "daily_quiz":
      return "Kuis Harian";
    case "drilling":
      return "Drilling";
    default:
      return mode;
  }
}

export function AnalyticsPage({ onNavigate }: AnalyticsPageProps) {
  const [scope, setScope] = useState<string>("all");
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);
  const [topicFilter, setTopicFilter] = useState<string>("ALL");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        scope,
        official_only: officialOnly ? "true" : "false",
      });
      const res = await apiRequest<AnalyticsResponse>(`/analytics?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat analisis hasil belajar.");
    } finally {
      setLoading(false);
    }
  }, [officialOnly, scope]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredTopics = useMemo(() => {
    if (!data) return [];
    const list = data.topic_stats || [];
    if (topicFilter === "ALL") return list;
    return list.filter((t) => t.subtest === topicFilter);
  }, [data, topicFilter]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <RegionSkeleton rows={4} />
      </div>
    );
  }

  if (error || !data) {
    return <RegionError message={error || "Data analisis tidak tersedia."} onRetry={load} />;
  }

  const { summary, distribution, focus, strongest, weakest } = data;
  const answerRatePct =
    summary.total_questions > 0
      ? Math.round((summary.answered_questions / summary.total_questions) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Summary Meta */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary-light">
                <BarChart3 className="mr-1 size-3.5" aria-hidden="true" />
                Analisis Hasil Belajar
              </Badge>
              {summary.last_activity_at ? (
                <Badge variant="outline">
                  <Clock className="mr-1 size-3" aria-hidden="true" />
                  Terakhir: {formatDateID(summary.last_activity_at)}
                </Badge>
              ) : null}
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              Pemetaan Progres &amp; Kesiapan SKD
            </h1>
            <CardDescription>
              Pantau tren skor Tryout CAT, akurasi per topik TWK/TIU/TKP, dan tentukan fokus latihan berikutnya.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="tabular-nums">
              {summary.completed_sessions} sesi selesai
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              Skor tertinggi {summary.highest_score}
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {/* Dynamic Focus Recommendation */}
      <Card className="border-primary/25 bg-primary/5">
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Sparkles className="size-4" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-semibold text-foreground">{focus.title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{focus.message}</p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="shrink-0"
            onClick={() => onNavigate(focus.action_hash)}
          >
            {focus.action_label}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </CardContent>
      </Card>

      {/* Toolbar Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter aktivitas">
          {SCOPES.map((sc) => (
            <Button
              key={sc.id}
              type="button"
              size="sm"
              variant={scope === sc.id ? "default" : "outline"}
              onClick={() => {
                setScope(sc.id);
                if (sc.id === "drilling" || sc.id === "daily_quiz") {
                  setOfficialOnly(false);
                }
              }}
            >
              {sc.label}
            </Button>
          ))}
        </div>

        {scope === "all" || scope === "cat_tryout" ? (
          <Button
            type="button"
            size="sm"
            variant={officialOnly ? "secondary" : "outline"}
            onClick={() => setOfficialOnly((prev) => !prev)}
          >
            <ClipboardCheck className="size-3.5" aria-hidden="true" />
            {officialOnly ? "Mode: Hanya Resmi (#1)" : "Filter: Semua Percobaan"}
          </Button>
        ) : null}
      </div>

      {/* Section 1: 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Sesi Selesai</span>
            <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {summary.completed_sessions}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {summary.total_tryouts} Tryout • {summary.total_daily_quizzes} Harian • {summary.total_drilling} Drilling
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Soal Terjawab</span>
            <Target className="size-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {summary.answered_questions.toLocaleString("id-ID")}
              <span className="text-sm font-normal text-muted-foreground">
                /{summary.total_questions.toLocaleString("id-ID")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Ketuntasan pengerjaan {answerRatePct}%
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Skor Tertinggi</span>
            <Award className="size-4 text-amber-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {summary.highest_score}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Rata-rata sesi {summary.average_score}
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-muted-foreground">Akurasi Terjawab</span>
            <TrendingUp className="size-4 text-emerald-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="flex flex-col gap-0.5">
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {summary.answered_accuracy_pct}%
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Dari seluruh soal: {summary.overall_accuracy_pct}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Section 2: Achievement / Diagnostic Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Card size="sm">
          <CardContent className="flex items-center gap-3 py-3.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Clock className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Durasi Belajar Total</p>
              <p className="text-base font-semibold tabular-nums text-foreground">
                {formatStudyDuration(summary.total_study_seconds)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="flex items-center gap-3 py-3.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              {summary.score_delta_pct !== null && summary.score_delta_pct !== undefined && summary.score_delta_pct < 0 ? (
                <ArrowDownRight className="size-4" aria-hidden="true" />
              ) : (
                <ArrowUpRight className="size-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Perubahan Skor Terakhir</p>
              <p className="text-base font-semibold tabular-nums text-foreground">
                {summary.score_delta_pct !== null && summary.score_delta_pct !== undefined
                  ? `${summary.score_delta_pct > 0 ? "+" : ""}${summary.score_delta_pct}%`
                  : "—"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="flex items-center gap-3 py-3.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Award className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Subtes Terkuat</p>
              <p className="truncate text-sm font-semibold text-foreground">
                {strongest ? `${strongest.subtest} (${strongest.accuracy_pct}%)` : "—"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="flex items-center gap-3 py-3.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
              <Flame className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Perlu Ditingkatkan</p>
              <p className="truncate text-sm font-semibold text-foreground">
                {weakest ? `${weakest.subtest} (${weakest.accuracy_pct}%)` : "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Section 3: Answer Distribution & Score Trend */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Distribusi Jawaban</CardTitle>
            <CardDescription>
              Proporsi jawaban poin maksimal, kurang tepat, dan belum dijawab.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {distribution.total_questions === 0 ? (
              <RegionEmpty
                title="Belum Ada Data Jawaban"
                description="Selesaikan satu sesi latihan untuk melihat distribusi jawaban Anda."
              />
            ) : (
              <div className="flex flex-col items-center gap-6 sm:flex-row">
                <AnswerDonutChart
                  total={distribution.total_questions}
                  correct={distribution.correct_count}
                  wrong={distribution.wrong_count}
                  unanswered={distribution.unanswered_count}
                />
                <div className="flex w-full flex-col gap-2.5">
                  <div className="flex items-center justify-between rounded-lg border border-border bg-emerald-500/5 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2 font-medium text-foreground">
                      <span className="size-2.5 rounded-full bg-emerald-500" />
                      Poin Maksimal / Benar
                    </span>
                    <span className="tabular-nums font-semibold text-foreground">
                      {distribution.correct_count} ({distribution.correct_pct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border bg-destructive/5 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2 font-medium text-foreground">
                      <span className="size-2.5 rounded-full bg-destructive" />
                      Salah / Poin Parsial
                    </span>
                    <span className="tabular-nums font-semibold text-foreground">
                      {distribution.wrong_count} ({distribution.wrong_pct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2 font-medium text-muted-foreground">
                      <span className="size-2.5 rounded-full bg-muted-foreground/50" />
                      Tidak Dijawab
                    </span>
                    <span className="tabular-nums font-semibold text-muted-foreground">
                      {distribution.unanswered_count} ({distribution.unanswered_pct}%)
                    </span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle>Tren Skor</CardTitle>
              <CardDescription>Persentase pencapaian skor pada 20 sesi terakhir.</CardDescription>
            </div>
            {summary.score_delta_pct !== null && summary.score_delta_pct !== undefined ? (
              <Badge variant={summary.score_delta_pct >= 0 ? "success-light" : "destructive-light"}>
                {summary.score_delta_pct >= 0 ? "+" : ""}
                {summary.score_delta_pct}%
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent>
            {data.score_trend.length === 0 ? (
              <RegionEmpty
                title="Belum Ada Tren Skor"
                description="Grafik perkembangan akan muncul setelah Anda menyelesaikan sesi latihan."
              />
            ) : (
              <ScoreTrendChart points={data.score_trend} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section 4: Performa per Subtes & Topik */}
      <Frame>
        <FrameHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <FrameTitle>Performa per Subtes &amp; Topik</FrameTitle>
            <FrameDescription>
              Untuk TKP, akurasi dihitung dari persentase perolehan poin terhadap skor maksimal (5/soal).
            </FrameDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["ALL", "TWK", "TIU", "TKP"].map((st) => (
              <Button
                key={st}
                type="button"
                size="xs"
                variant={topicFilter === st ? "default" : "outline"}
                onClick={() => setTopicFilter(st)}
              >
                {st === "ALL" ? "Semua Subtes" : st}
              </Button>
            ))}
          </div>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-4">
          {data.subtest_stats.length === 0 ? (
            <RegionEmpty
              title="Belum Ada Data Subtes"
              description="Selesaikan tryout atau sesi drilling untuk melihat rincian akurasi per subtes dan topik."
              actionLabel="Mulai Drilling Soal"
              onAction={() => onNavigate("#/drilling")}
            />
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-3">
                {data.subtest_stats.map((st) => (
                  <div
                    key={st.subtest}
                    className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline">{st.subtest}</Badge>
                      <span className="text-xs font-semibold tabular-nums text-foreground">
                        {st.accuracy_pct}%
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground">{st.label}</p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, st.accuracy_pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                      <span>
                        {st.subtest === "TKP"
                          ? `Skor ${st.score_earned}/${st.max_score}`
                          : `Benar ${st.correct_count}/${st.total}`}
                      </span>
                      <span>Rata-rata {st.avg_score}/sesi</span>
                    </div>
                  </div>
                ))}
              </div>

              {filteredTopics.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Rincian Topik ({filteredTopics.length})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredTopics.map((tp) => (
                      <div
                        key={`${tp.subtest}-${tp.category}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="secondary" size="sm">
                              {tp.subtest}
                            </Badge>
                            <span className="truncate text-sm font-medium text-foreground">
                              {tp.category}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                            Akurasi {tp.accuracy_pct}% • {tp.total} soal
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            const catParam =
                              tp.category && tp.category !== "Umum"
                                ? `&category=${encodeURIComponent(tp.category)}`
                                : "";
                            onNavigate(`#/drilling?subtest=${encodeURIComponent(tp.subtest)}${catParam}`);
                          }}
                        >
                          Latih
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </FramePanel>
      </Frame>

      {/* Section 5: Riwayat Terbaru */}
      <Frame>
        <FrameHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <FrameTitle>Pengerjaan Terbaru</FrameTitle>
            <FrameDescription>10 sesi terakhir dari Tryout CAT, Kuis Harian, dan Drilling.</FrameDescription>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => onNavigate("#/riwayat")}>
            Semua Riwayat
          </Button>
        </FrameHeader>
        <FramePanel className="p-0">
          {data.recent_sessions.length === 0 ? (
            <div className="p-6">
              <RegionEmpty
                title="Belum Ada Sesi Terbaru"
                description="Riwayat pengerjaan akan muncul di sini setelah Anda menyelesaikan latihan."
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.recent_sessions.map((item) => (
                <div
                  key={item.uuid}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" size="sm">
                        {modeLabel(item.mode)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDateID(item.completed_at)}
                      </span>
                    </div>
                    <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {item.question_count} soal • Skor {item.score}/{item.max_score} ({item.accuracy_pct}%) •{" "}
                      {formatStudyDuration(item.duration_seconds)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full shrink-0 sm:w-auto"
                    onClick={() => onNavigate(item.review_route)}
                  >
                    Buka Pembahasan
                  </Button>
                </div>
              ))}
            </div>
          )}
        </FramePanel>
      </Frame>
    </div>
  );
}

function AnswerDonutChart({
  total,
  correct,
  wrong,
  unanswered,
}: {
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
}) {
  const radius = 40;
  const circ = 2 * Math.PI * radius;
  const cLen = total > 0 ? (correct / total) * circ : 0;
  const wLen = total > 0 ? (wrong / total) * circ : 0;
  const uLen = Math.max(0, circ - cLen - wLen);

  return (
    <div className="relative flex size-36 shrink-0 items-center justify-center">
      <svg viewBox="0 0 100 100" className="size-36 -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="12"
          className="text-muted/40"
        />
        {uLen > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            strokeDasharray={`${uLen} ${circ}`}
            strokeDashoffset={-(cLen + wLen)}
            className="text-muted-foreground/30"
          />
        ) : null}
        {wLen > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            strokeDasharray={`${wLen} ${circ}`}
            strokeDashoffset={-cLen}
            className="text-destructive"
          />
        ) : null}
        {cLen > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            strokeDasharray={`${cLen} ${circ}`}
            strokeDashoffset={0}
            className="text-emerald-500"
          />
        ) : null}
      </svg>
      <div className="absolute flex flex-col items-center text-center">
        <span className="text-lg font-semibold tabular-nums text-foreground">
          {total.toLocaleString("id-ID")}
        </span>
        <span className="text-xs text-muted-foreground">Soal</span>
      </div>
    </div>
  );
}

function ScoreTrendChart({ points }: { points: AnalyticsTrendPoint[] }) {
  const width = 520;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = points.map((pt, idx) => {
    const x = points.length === 1 ? padX + innerW / 2 : padX + (idx / (points.length - 1)) * innerW;
    const clamped = Math.min(100, Math.max(0, pt.score_pct));
    const y = padY + innerH - (clamped / 100) * innerH;
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : "";

  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-48 w-full overflow-visible">
        <defs>
          <linearGradient id="scoreTrendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padY + innerH - (tick / 100) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="currentColor"
                strokeDasharray="3 3"
                className="text-border"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[10px] tabular-nums"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {coords.length > 1 ? (
          <path d={areaPath} fill="url(#scoreTrendGrad)" className="text-primary" />
        ) : null}
        {coords.length > 1 ? (
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-primary"
          />
        ) : null}

        {coords.map((c, idx) => (
          <g key={c.pt.uuid + idx}>
            <circle cx={c.x} cy={c.y} r="4" className="fill-primary stroke-background" strokeWidth="2">
              <title>{`${c.pt.title}: ${c.pt.score}/${c.pt.max_score} (${c.pt.score_pct}%)`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Sesi terlama ({points[0] ? formatDateID(points[0].completed_at) : ""})</span>
        <span>
          Terbaru ({points[points.length - 1] ? `${points[points.length - 1].score_pct}%` : ""})
        </span>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Eraser,
  Flag,
  LayoutGrid,
  Play,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Target,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatDateID, formatHMS } from "@/lib/format";
import type {
  DrillingReviewResponse,
  DrillingSessionDetail,
  DrillingTopicsResponse,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { QuestionReportDialog } from "@/components/QuestionReportDialog";
import { PreExamReportNoticeDialog } from "@/components/PreExamReportNoticeDialog";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import { RichText } from "@/components/RichText";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface DrillingPageProps {
  sessionUUID?: string;
  initialSubtest?: string;
  initialCategory?: string;
  onNavigate: (hash: string) => void;
}

const SUBTESTS = [
  { id: "ALL", label: "Semua Subtes" },
  { id: "TWK", label: "TWK" },
  { id: "TIU", label: "TIU" },
  { id: "TKP", label: "TKP" },
];

const SOURCE_MODES = [
  { id: "random", label: "Acak", desc: "Campuran acak dari bank soal" },
  { id: "unseen_first", label: "Prioritas Baru", desc: "Dahulukan soal yang belum pernah dikerjakan" },
  { id: "wrong_only", label: "Ulangi Salah", desc: "Khusus soal yang pernah salah dijawab" },
];

const COUNT_PRESETS = [10, 20, 30, 50];
const DURATION_PRESETS = [10, 15, 30, 45];

export function DrillingPage({
  sessionUUID,
  initialSubtest,
  initialCategory,
  onNavigate,
}: DrillingPageProps) {
  if (sessionUUID) {
    return <DrillingSessionView sessionUUID={sessionUUID} onNavigate={onNavigate} />;
  }
  return (
    <DrillingSetupView
      initialSubtest={initialSubtest}
      initialCategory={initialCategory}
      onNavigate={onNavigate}
    />
  );
}

function DrillingSetupView({
  initialSubtest,
  initialCategory,
  onNavigate,
}: {
  initialSubtest?: string;
  initialCategory?: string;
  onNavigate: (hash: string) => void;
}) {
  const [data, setData] = useState<DrillingTopicsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subtest, setSubtest] = useState(() => {
    const st = (initialSubtest || "ALL").toUpperCase();
    return st === "TWK" || st === "TIU" || st === "TKP" ? st : "ALL";
  });
  const [category, setCategory] = useState(initialCategory || "");
  const [sourceMode, setSourceMode] = useState("random");
  const [questionCount, setQuestionCount] = useState(20);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<DrillingTopicsResponse>("/drilling/topics");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data drilling.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredTopics = useMemo(() => {
    if (!data) return [];
    if (subtest === "ALL") {
      // Merge same category names across subtests for ALL view, or show with subtest prefix
      return data.topics;
    }
    return data.topics.filter((t) => t.subtest === subtest);
  }, [data, subtest]);

  const paceSeconds = useMemo(() => {
    if (!questionCount || questionCount <= 0) return 0;
    return Math.round((durationMinutes * 60) / questionCount);
  }, [durationMinutes, questionCount]);

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    const safeCount = Math.min(100, Math.max(5, Number(questionCount) || 20));
    const safeDur = Math.min(120, Math.max(1, Number(durationMinutes) || 15));

    setStarting(true);
    try {
      const detail = await apiRequest<DrillingSessionDetail>("/drilling/sessions", {
        method: "POST",
        body: JSON.stringify({
          subtest,
          category,
          source_mode: sourceMode,
          question_count: safeCount,
          duration_minutes: safeDur,
        }),
      });
      onNavigate(`#/drilling/${encodeURIComponent(detail.session.uuid)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memulai sesi drilling.");
    } finally {
      setStarting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <RegionSkeleton rows={4} />
      </div>
    );
  }

  if (error || !data) {
    return <RegionError message={error || "Gagal memuat halaman drilling."} onRetry={load} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary-light">Latihan Fokus Topik</Badge>
          <Badge variant="outline">{data.total_questions.toLocaleString("id-ID")} Soal Bank</Badge>
        </div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
          Drilling Soal SKD
        </h1>
        <p className="text-sm text-muted-foreground">
          Atur target subtes, topik spesifik, jumlah soal, dan durasi waktu sesuai kebutuhan belajar Anda.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
              <CardTitle>Konfigurasi Sesi Drilling</CardTitle>
            </div>
            <CardDescription>
              Sesi drilling terpisah dari peringkat resmi Tryout CAT sehingga Anda bebas bereksperimen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleStart} className="flex flex-col gap-5">
              {/* Subtes */}
              <div className="flex flex-col gap-2">
                <Label>1. Pilih Subtes</Label>
                <div className="flex flex-wrap gap-2">
                  {SUBTESTS.map((st) => {
                    const count = data.subtest_counts?.[st.id] ?? 0;
                    const active = subtest === st.id;
                    return (
                      <Button
                        key={st.id}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() => {
                          setSubtest(st.id);
                          setCategory("");
                        }}
                      >
                        {st.label}
                        <span className="ml-1 text-xs opacity-75 tabular-nums">({count})</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Topik / Kategori */}
              <div className="flex flex-col gap-2">
                <Label>2. Pilih Topik / Kategori (Opsional)</Label>
                <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-muted/20 p-2.5">
                  <Button
                    type="button"
                    size="xs"
                    variant={category === "" ? "default" : "outline"}
                    onClick={() => setCategory("")}
                  >
                    Semua Topik
                  </Button>
                  {filteredTopics.map((t) => {
                    const active = category === t.category;
                    return (
                      <Button
                        key={`${t.subtest}-${t.category}`}
                        type="button"
                        size="xs"
                        variant={active ? "default" : "outline"}
                        onClick={() => {
                          if (subtest === "ALL") {
                            setSubtest(t.subtest);
                          }
                          setCategory(t.category);
                        }}
                      >
                        {subtest === "ALL" ? `${t.subtest} · ` : ""}
                        {t.category}
                        <span className="ml-1 opacity-75 tabular-nums">({t.count})</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Mode Sumber Soal */}
              <div className="flex flex-col gap-2">
                <Label>3. Mode Pengambilan Soal</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {SOURCE_MODES.map((m) => {
                    const active = sourceMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSourceMode(m.id)}
                        className={cn(
                          "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors",
                          active
                            ? "border-primary bg-primary/5 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:border-border/80 hover:text-foreground"
                        )}
                      >
                        <span className="text-sm font-medium text-foreground">{m.label}</span>
                        <span className="text-xs leading-snug">{m.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Jumlah Soal & Durasi */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="drilling-count">4. Jumlah Soal (5–100)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {COUNT_PRESETS.map((n) => (
                      <Button
                        key={n}
                        type="button"
                        size="xs"
                        variant={questionCount === n ? "default" : "outline"}
                        onClick={() => setQuestionCount(n)}
                      >
                        {n}
                      </Button>
                    ))}
                  </div>
                  <Input
                    id="drilling-count"
                    type="number"
                    min={5}
                    max={100}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="drilling-duration">5. Durasi Menit (1–120)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((m) => (
                      <Button
                        key={m}
                        type="button"
                        size="xs"
                        variant={durationMinutes === m ? "default" : "outline"}
                        onClick={() => setDurationMinutes(m)}
                      >
                        {m} mnt
                      </Button>
                    ))}
                  </div>
                  <Input
                    id="drilling-duration"
                    type="number"
                    min={1}
                    max={120}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock className="size-4 text-primary" aria-hidden="true" />
                  <span>
                    Estimasi kecepatan:{" "}
                    <strong className="text-foreground tabular-nums">{paceSeconds} detik / soal</strong>
                  </span>
                </div>
                <Button type="submit" disabled={starting} className="w-full sm:w-auto">
                  <Play className="size-4" aria-hidden="true" />
                  {starting ? "Menyiapkan Soal..." : "Mulai Drilling Sekarang"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Riwayat Drilling */}
        <Frame>
          <FrameHeader>
            <FrameTitle>Riwayat Drilling Terakhir</FrameTitle>
            <FrameDescription>Lanjutkan sesi aktif atau tinjau ulang pembahasan drilling.</FrameDescription>
          </FrameHeader>
          <FramePanel className="p-0">
            {data.recent_sessions.length === 0 ? (
              <div className="p-6">
                <RegionEmpty
                  title="Belum Ada Sesi Drilling"
                  description="Mulai sesi drilling pertama Anda dari formulir di samping untuk melatih topik tertentu."
                />
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.recent_sessions.map((sess) => {
                  const isDone = sess.status === "completed";
                  return (
                    <div key={sess.uuid} className="flex items-center justify-between gap-3 p-4">
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" size="sm">
                            {sess.subtest}
                          </Badge>
                          {sess.category ? (
                            <Badge variant="secondary" size="sm">
                              {sess.category}
                            </Badge>
                          ) : null}
                          <Badge variant={isDone ? "success-light" : "warning-light"} size="sm">
                            {isDone ? "Selesai" : "Berlangsung"}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium text-foreground tabular-nums">
                          {sess.question_count} Soal •{" "}
                          {isDone
                            ? `Skor ${sess.total_score}/${sess.max_score} (${sess.correct_count} benar)`
                            : `${Math.round(sess.duration_seconds / 60)} menit`}
                        </p>
                        <p className="text-xs text-muted-foreground">{formatDateID(sess.started_at)}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={isDone ? "outline" : "default"}
                        onClick={() => onNavigate(`#/drilling/${encodeURIComponent(sess.uuid)}`)}
                      >
                        {isDone ? "Pembahasan" : "Lanjutkan"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </FramePanel>
        </Frame>
      </div>
    </div>
  );
}

function DrillingSessionView({
  sessionUUID,
  onNavigate,
}: {
  sessionUUID: string;
  onNavigate: (hash: string) => void;
}) {
  const [detail, setDetail] = useState<DrillingSessionDetail | null>(null);
  const [review, setReview] = useState<DrillingReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string | null>>({});
  const [doubtful, setDoubtful] = useState<Record<number, boolean>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"all" | "wrong" | "correct">("all");
  const [reportTarget, setReportTarget] = useState<{ questionId: number; seqNo: number } | null>(null);
  const [noticeAcked, setNoticeAcked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(`jadicasn_drilling_notice_${sessionUUID}`) === "1";
    } catch {
      return false;
    }
  });
  const autoSubmittedRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setNoticeAcked(sessionStorage.getItem(`jadicasn_drilling_notice_${sessionUUID}`) === "1");
    } catch {
      setNoticeAcked(false);
    }
    setLoading(true);
    setError("");
    autoSubmittedRef.current = false;
    try {
      const res = await apiRequest<DrillingSessionDetail>(
        `/drilling/sessions/${encodeURIComponent(sessionUUID)}`
      );
      if (res.session.status === "completed") {
        const rev = await apiRequest<DrillingReviewResponse>(
          `/drilling/sessions/${encodeURIComponent(sessionUUID)}/review`
        );
        setReview(rev);
        setDetail(null);
      } else {
        setDetail(res);
        setReview(null);
        setRemainingSec(res.remaining_seconds);
        const ansMap: Record<number, string | null> = {};
        const dbtMap: Record<number, boolean> = {};
        for (const q of res.questions) {
          ansMap[q.question_id] = q.selected_option ?? null;
          dbtMap[q.question_id] = q.is_marked_doubt;
        }
        setAnswers(ansMap);
        setDoubtful(dbtMap);
        setCurrentIdx(0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat sesi drilling.");
    } finally {
      setLoading(false);
    }
  }, [sessionUUID]);

  useEffect(() => {
    try {
      setNoticeAcked(sessionStorage.getItem(`jadicasn_drilling_notice_${sessionUUID}`) === "1");
    } catch {
      setNoticeAcked(false);
    }
    void load();
  }, [load, sessionUUID]);

  const handleSubmit = useCallback(
    async (isAuto = false) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        const rev = await apiRequest<DrillingReviewResponse>(
          `/drilling/sessions/${encodeURIComponent(sessionUUID)}/submit`,
          { method: "POST" }
        );
        setReview(rev);
        setDetail(null);
        toast.success(isAuto ? "Waktu habis — sesi drilling otomatis dikumpulkan." : "Sesi drilling selesai!");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal mengumpulkan sesi drilling.");
      } finally {
        setSubmitting(false);
      }
    },
    [sessionUUID, submitting]
  );

  useEffect(() => {
    if (!detail || detail.session.status !== "in_progress") return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [detail, handleSubmit]);

  async function persistAnswer(questionId: number, selectedOption?: string | null, isDoubt?: boolean) {
    setSavingState("saving");
    try {
      await apiRequest(`/drilling/sessions/${encodeURIComponent(sessionUUID)}/answers`, {
        method: "PATCH",
        body: JSON.stringify({
          answers: [
            {
              question_id: questionId,
              ...(selectedOption !== undefined ? { selected_option: selectedOption ?? "" } : {}),
              ...(isDoubt !== undefined ? { is_marked_doubt: isDoubt } : {}),
            },
          ],
        }),
      });
      setSavingState("saved");
    } catch {
      setSavingState("idle");
    }
  }

  function selectOption(questionId: number, optionKey: string | null) {
    setAnswers((prev) => ({ ...prev, [questionId]: optionKey }));
    void persistAnswer(questionId, optionKey, undefined);
  }

  function toggleDoubt(questionId: number) {
    const next = !doubtful[questionId];
    setDoubtful((prev) => ({ ...prev, [questionId]: next }));
    void persistAnswer(questionId, undefined, next);
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <RegionSkeleton rows={4} />
      </div>
    );
  }

  if (error) {
    return <RegionError message={error} onRetry={load} />;
  }

  if (review) {
    const pct =
      review.session.max_score > 0
        ? Math.round((review.session.total_score / review.session.max_score) * 100)
        : 0;
    const filteredItems = review.items.filter((it) => {
      if (reviewFilter === "wrong") return !it.is_correct;
      if (reviewFilter === "correct") return it.is_correct;
      return true;
    });

    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success-light">Hasil Drilling</Badge>
              <Badge variant="outline">{review.session.subtest}</Badge>
              {review.session.category ? <Badge variant="secondary">{review.session.category}</Badge> : null}
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              Evaluasi &amp; Pembahasan Drilling
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onNavigate("#/drilling")}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Drilling Baru
            </Button>
          </div>
        </div>

        {/* Summary KPI */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card size="sm">
            <CardHeader className="pb-1">
              <span className="text-xs font-medium text-muted-foreground">Total Skor</span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {review.session.total_score}
                <span className="text-sm font-normal text-muted-foreground">/{review.session.max_score}</span>
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader className="pb-1">
              <span className="text-xs font-medium text-muted-foreground">Skor Maksimal / Benar</span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {review.session.correct_count}
                <span className="text-sm font-normal text-muted-foreground">/{review.session.question_count}</span>
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader className="pb-1">
              <span className="text-xs font-medium text-muted-foreground">Soal Terjawab</span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {review.answered_count}
                <span className="text-sm font-normal text-muted-foreground">/{review.session.question_count}</span>
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader className="pb-1">
              <span className="text-xs font-medium text-muted-foreground">Akurasi Skor</span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-primary">{pct}%</div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="pembahasan">
          <TabsList>
            <TabsTrigger value="statistik">
              <BarChart3 className="size-4" aria-hidden="true" />
              Statistik Topik
            </TabsTrigger>
            <TabsTrigger value="pembahasan">
              <BookOpenCheck className="size-4" aria-hidden="true" />
              Pembahasan ({review.items.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="statistik" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>Akurasi per Subtes &amp; Kategori</CardTitle>
                <CardDescription>Identifikasi topik terlemah Anda untuk sesi drilling berikutnya.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {review.category_breakdown.map((cat) => {
                  const catPct = cat.max_score > 0 ? Math.round((cat.score_earned / cat.max_score) * 100) : 0;
                  return (
                    <div
                      key={`${cat.subtest}-${cat.category}`}
                      className="flex flex-col gap-2 rounded-lg border border-border p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" size="sm">
                            {cat.subtest}
                          </Badge>
                          <span className="text-sm font-medium text-foreground">{cat.category}</span>
                        </div>
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                          {cat.correct}/{cat.total} tepat • Skor {cat.score_earned}/{cat.max_score} ({catPct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(100, catPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="pembahasan" className="mt-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={reviewFilter === "all" ? "default" : "outline"}
                onClick={() => setReviewFilter("all")}
              >
                Semua ({review.items.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={reviewFilter === "wrong" ? "default" : "outline"}
                onClick={() => setReviewFilter("wrong")}
              >
                Perlu Perbaikan ({review.items.filter((i) => !i.is_correct).length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={reviewFilter === "correct" ? "default" : "outline"}
                onClick={() => setReviewFilter("correct")}
              >
                Sudah Tepat ({review.items.filter((i) => i.is_correct).length})
              </Button>
            </div>

            {filteredItems.map((item) => (
              <Card key={item.question_id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" size="sm">
                      No. {item.sort_order}
                    </Badge>
                    <Badge variant="secondary" size="sm">
                      {item.subtest} · {item.category}
                    </Badge>
                    {item.is_correct ? (
                      <Badge variant="success-light" size="sm">
                        <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
                        +{item.score_earned} Poin
                      </Badge>
                    ) : (
                      <Badge variant="destructive-light" size="sm">
                        <XCircle className="mr-1 size-3" aria-hidden="true" />
                        +{item.score_earned} Poin
                      </Badge>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setReportTarget({ questionId: item.question_id, seqNo: item.sort_order })}
                  >
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    Soal Rusak
                  </Button>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <div className="text-sm leading-relaxed text-foreground">
                    <RichText content={item.question_text} />
                    {item.question_images && item.question_images.length > 0 ? (
                      <div className="mt-3 flex flex-col gap-2">
                        {item.question_images.map((src, idx) => (
                          <img
                            key={idx}
                            src={src}
                            alt={`Gambar soal ${item.sort_order}`}
                            className="max-h-72 w-auto rounded-lg border border-border object-contain"
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2">
                    {item.options.map((opt) => {
                      const isSelected = item.selected_option === opt.key;
                      return (
                        <div
                          key={opt.key}
                          className={cn(
                            "flex items-start justify-between gap-3 rounded-lg border p-3 text-sm",
                            opt.is_correct
                              ? "border-emerald-500/50 bg-emerald-500/5 text-foreground"
                              : isSelected
                              ? "border-destructive/50 bg-destructive/5 text-foreground"
                              : "border-border bg-card text-muted-foreground"
                          )}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="font-semibold text-foreground">{opt.key}.</span>
                            <div className="flex flex-col gap-1.5">
                              <RichText content={opt.text} />
                              {opt.images && opt.images.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                  {opt.images.map((src, idx) => (
                                    <img
                                      key={idx}
                                      src={src}
                                      alt={`Opsi ${opt.key}`}
                                      className="max-h-36 rounded border border-border object-contain"
                                    />
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isSelected ? (
                              <Badge variant="outline" size="sm">
                                Pilihan Anda
                              </Badge>
                            ) : null}
                            <Badge variant={opt.is_correct ? "success-light" : "secondary"} size="sm">
                              {opt.score_weight} pt
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-lg border border-border bg-muted/30 p-4">
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Pembahasan
                    </p>
                    <div className="text-sm leading-relaxed text-foreground">
                      <RichText content={item.explanation_text || "Pembahasan belum tersedia."} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>

        {reportTarget ? (
          <QuestionReportDialog
            open={true}
            onOpenChange={(open) => {
              if (!open) setReportTarget(null);
            }}
            questionId={reportTarget.questionId}
            seqNo={reportTarget.seqNo}
          />
        ) : null}
      </div>
    );
  }

  if (!detail || detail.questions.length === 0) {
    return (
      <RegionEmpty
        title="Soal Tidak Ditemukan"
        description="Sesi drilling tidak memiliki daftar soal."
        actionLabel="Kembali ke Drilling"
        onAction={() => onNavigate("#/drilling")}
      />
    );
  }

  const currentQ = detail.questions[currentIdx] ?? detail.questions[0];
  const answeredTotal = detail.questions.filter((q) => Boolean(answers[q.question_id])).length;
  const doubtTotal = detail.questions.filter((q) => Boolean(doubtful[q.question_id])).length;

  const navigatorGrid = (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Terjawab: {answeredTotal}/{detail.questions.length}</span>
        <span>Ragu: {doubtTotal}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {detail.questions.map((q, idx) => {
          const isCurrent = idx === currentIdx;
          const isAnswered = Boolean(answers[q.question_id]);
          const isDoubt = Boolean(doubtful[q.question_id]);
          return (
            <button
              key={q.question_id}
              type="button"
              onClick={() => {
                setCurrentIdx(idx);
                setMobileNavOpen(false);
              }}
              aria-label={`Soal nomor ${q.sort_order}`}
              className={cn(
                "flex h-9 items-center justify-center rounded-md border text-xs font-medium tabular-nums transition-colors",
                isCurrent
                  ? "border-primary bg-primary text-primary-foreground"
                  : isDoubt
                  ? "border-amber-500/60 bg-amber-500/15 text-foreground"
                  : isAnswered
                  ? "border-emerald-500/50 bg-emerald-500/15 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-muted"
              )}
            >
              {q.sort_order}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Top Bar */}
      <Card size="sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2">
            <Target className="size-4 text-primary" aria-hidden="true" />
            <span className="text-sm font-semibold text-foreground">
              Drilling {detail.session.subtest}
              {detail.session.category ? ` · ${detail.session.category}` : ""}
            </span>
            <span className="text-xs text-muted-foreground">
              {savingState === "saving" ? "Menyimpan..." : savingState === "saved" ? "Tersimpan" : ""}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={remainingSec <= 60 ? "destructive-light" : "primary-light"}>
              <Clock className="mr-1 size-3.5" aria-hidden="true" />
              <span className="tabular-nums">{formatHMS(remainingSec)}</span>
            </Badge>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="lg:hidden"
              onClick={() => setMobileNavOpen(true)}
            >
              <LayoutGrid className="size-3.5" aria-hidden="true" />
              {currentQ.sort_order}/{detail.questions.length}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger
                render={<Button type="button" size="sm" disabled={submitting} />}
              >
                <Send className="size-3.5" aria-hidden="true" />
                Selesai
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Kumpulkan Sesi Drilling?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Anda telah menjawab {answeredTotal} dari {detail.questions.length} soal. Setelah dikumpulkan,
                    Anda dapat melihat skor dan pembahasan lengkap.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Lanjut Mengerjakan</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleSubmit(false)}>
                    Ya, Kumpulkan
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      {!noticeAcked ? (
        <RegionSkeleton rows={3} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_290px]">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                Soal No. {currentQ.sort_order} / {detail.questions.length}
              </Badge>
              <Badge variant="secondary">
                {currentQ.subtest} · {currentQ.category}
              </Badge>
            </div>
            {answers[currentQ.question_id] ? (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() => selectOption(currentQ.question_id, null)}
              >
                <Eraser className="size-3.5" aria-hidden="true" />
                Kosongkan Pilihan
              </Button>
            ) : null}
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            <div className="text-sm leading-relaxed text-foreground">
              <RichText content={currentQ.question_text} />
              {currentQ.question_images && currentQ.question_images.length > 0 ? (
                <div className="mt-3 flex flex-col gap-2">
                  {currentQ.question_images.map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt={`Gambar soal ${currentQ.sort_order}`}
                      className="max-h-72 w-auto rounded-lg border border-border object-contain"
                    />
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              {currentQ.options.map((opt) => {
                const selected = answers[currentQ.question_id] === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => selectOption(currentQ.question_id, opt.key)}
                    className={cn(
                      "flex items-start gap-3 rounded-lg border p-3.5 text-left text-sm transition-colors",
                      selected
                        ? "border-primary bg-primary/5 text-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted/40"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted/40 text-foreground"
                      )}
                    >
                      {opt.key}
                    </span>
                    <div className="flex flex-col gap-1.5">
                      <RichText content={opt.text} />
                      {opt.images && opt.images.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {opt.images.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt={`Opsi ${opt.key}`}
                              className="max-h-36 rounded border border-border object-contain"
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Action bar: Sebelumnya/Selanjutnya on top (h-11), Ragu-Ragu & Soal Rusak below */}
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  className="h-11"
                  disabled={currentIdx >= detail.questions.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(detail.questions.length - 1, i + 1))}
                >
                  Selanjutnya
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={doubtful[currentQ.question_id] ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => toggleDoubt(currentQ.question_id)}
                >
                  <Flag className="size-3.5" aria-hidden="true" />
                  {doubtful[currentQ.question_id] ? "Batal Ragu" : "Ragu-Ragu"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setReportTarget({ questionId: currentQ.question_id, seqNo: currentQ.sort_order })
                  }
                >
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Soal Rusak
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Desktop Navigator */}
        <Card className="hidden h-fit lg:block">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Navigasi Soal ({detail.questions.length})</CardTitle>
          </CardHeader>
          <CardContent>{navigatorGrid}</CardContent>
        </Card>
      </div>
      )}

      <PreExamReportNoticeDialog
        open={!noticeAcked}
        title="Sebelum Mulai Drilling Soal"
        onAcknowledge={() => {
          try {
            sessionStorage.setItem(`jadicasn_drilling_notice_${sessionUUID}`, "1");
          } catch {
            // ignore storage errors
          }
          setNoticeAcked(true);
        }}
      />

      {/* Mobile Navigator Sheet */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Navigasi Soal ({detail.questions.length})</SheetTitle>
          </SheetHeader>
          <div className="mt-4">{navigatorGrid}</div>
        </SheetContent>
      </Sheet>

      {reportTarget ? (
        <QuestionReportDialog
          open={true}
          onOpenChange={(open) => {
            if (!open) setReportTarget(null);
          }}
          questionId={reportTarget.questionId}
          seqNo={reportTarget.seqNo}
        />
      ) : null}
    </div>
  );
}

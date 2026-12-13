import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eraser,
  Flag,
  LayoutGrid,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatHMS } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttemptSession } from "@/types/api";
import { QuestionReportDialog } from "@/components/QuestionReportDialog";
import { PreExamReportNoticeDialog } from "@/components/PreExamReportNoticeDialog";
import { RegionError, RegionSkeleton } from "@/components/RegionState";
import { RichText } from "@/components/RichText";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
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
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface AnswerState {
  selected_option: string | null;
  is_doubtful: boolean;
}

export function ExamRunnerPage({
  attemptUUID,
  onNavigate,
}: {
  attemptUUID: string;
  onNavigate: (hash: string) => void;
}) {
  const [session, setSession] = useState<AttemptSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const [dirtyIds, setDirtyIds] = useState<number[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [navSubtest, setNavSubtest] = useState<"ALL" | "TWK" | "TIU" | "TKP">("ALL");
  const [finishOpen, setFinishOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [noticeAcked, setNoticeAcked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(`jadicasn_report_notice_${attemptUUID}`) === "1";
    } catch {
      return false;
    }
  });

  const answersRef = useRef(answers);
  const dirtyRef = useRef(dirtyIds);
  const sessionRef = useRef(session);
  const autoSubmittedRef = useRef(false);

  answersRef.current = answers;
  dirtyRef.current = dirtyIds;
  sessionRef.current = session;

  const draftKey = `maucasn_draft_${attemptUUID}`;

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<AttemptSession>(`/attempts/${encodeURIComponent(attemptUUID)}`);
      if (res.status === "completed") {
        onNavigate(`#/pembahasan/${encodeURIComponent(attemptUUID)}`);
        return;
      }

      let localDraft: Record<string, AnswerState & { dirty?: boolean }> = {};
      try {
        localDraft = JSON.parse(localStorage.getItem(draftKey) || "{}");
      } catch {
        localDraft = {};
      }

      const initialAnswers: Record<number, AnswerState> = {};
      const initialDirty: number[] = [];

      for (const q of res.questions || []) {
        const local = localDraft[String(q.id)];
        if (local) {
          initialAnswers[q.id] = {
            selected_option: local.selected_option ?? q.selected_option ?? null,
            is_doubtful: Boolean(local.is_doubtful ?? q.is_doubtful),
          };
          if (local.dirty) initialDirty.push(q.id);
        } else {
          initialAnswers[q.id] = {
            selected_option: q.selected_option ?? null,
            is_doubtful: Boolean(q.is_doubtful),
          };
        }
      }

      const serverNowMs = new Date(res.server_now).getTime();
      const expiresAtMs = new Date(res.expires_at).getTime();
      setRemainingSec(Math.max(0, Math.floor((expiresAtMs - serverNowMs) / 1000)));
      setSession(res);
      setAnswers(initialAnswers);
      setDirtyIds(initialDirty);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat sesi ujian.");
    } finally {
      setLoading(false);
    }
  }, [attemptUUID, draftKey, onNavigate]);

  useEffect(() => {
    try {
      setNoticeAcked(sessionStorage.getItem(`jadicasn_report_notice_${attemptUUID}`) === "1");
    } catch {
      setNoticeAcked(false);
    }
    void loadSession();
  }, [attemptUUID, loadSession]);

  const persistLocalDraft = useCallback(
    (nextAnswers: Record<number, AnswerState>, nextDirty: number[]) => {
      const s = sessionRef.current;
      if (!s) return;
      const dirtySet = new Set(nextDirty);
      const dump: Record<number, AnswerState & { dirty: boolean }> = {};
      for (const q of s.questions || []) {
        const a = nextAnswers[q.id] || { selected_option: null, is_doubtful: false };
        dump[q.id] = {
          selected_option: a.selected_option,
          is_doubtful: a.is_doubtful,
          dirty: dirtySet.has(q.id),
        };
      }
      try {
        localStorage.setItem(draftKey, JSON.stringify(dump));
      } catch {
        // Ignore storage quota errors
      }
    },
    [draftKey]
  );

  const flushAnswers = useCallback(async () => {
    const ids = dirtyRef.current;
    if (ids.length === 0) return;
    setSyncing(true);
    try {
      const payload = ids.map((qid) => {
        const a = answersRef.current[qid] || { selected_option: null, is_doubtful: false };
        return {
          question_id: qid,
          selected_option: a.selected_option,
          is_doubtful: a.is_doubtful,
        };
      });
      await apiRequest(`/attempts/${encodeURIComponent(attemptUUID)}/answers`, {
        method: "PATCH",
        body: { answers: payload },
      });
      setSyncFailed(false);
      setDirtyIds((prev) => {
        const flushed = new Set(ids);
        const remaining = prev.filter((id) => !flushed.has(id));
        persistLocalDraft(answersRef.current, remaining);
        return remaining;
      });
    } catch {
      setSyncFailed(true);
    } finally {
      setSyncing(false);
    }
  }, [attemptUUID, persistLocalDraft]);

  const submitExam = useCallback(
    async (isAuto = false) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        if (dirtyRef.current.length > 0) {
          await flushAnswers();
        }
        await apiRequest(`/attempts/${encodeURIComponent(attemptUUID)}/submit`, {
          method: "POST",
        });
        try {
          localStorage.removeItem(draftKey);
        } catch {
          // Ignore
        }
        toast.success(
          isAuto ? "Waktu habis! Ujian otomatis diselesaikan." : "Ujian selesai! Memuat pembahasan..."
        );
        onNavigate(`#/pembahasan/${encodeURIComponent(attemptUUID)}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menyelesaikan ujian.");
        setSubmitting(false);
      }
    },
    [attemptUUID, draftKey, flushAnswers, onNavigate, submitting]
  );

  // Sync every 4 seconds & auto-flush when connection returns
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      void flushAnswers();
    }, 4000);
    const onOnline = () => {
      void flushAnswers();
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [flushAnswers, session]);

  // Countdown timer
  useEffect(() => {
    if (!session || remainingSec === null) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void submitExam(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remainingSec !== null, session, submitExam]);

  const questions = session?.questions || [];
  const currentQuestion = questions[currentIndex];

  const stats = useMemo(() => {
    let answered = 0;
    let doubtful = 0;
    for (const q of questions) {
      const a = answers[q.id];
      if (a?.selected_option) answered += 1;
      if (a?.is_doubtful) doubtful += 1;
    }
    return {
      answered,
      doubtful,
      unanswered: Math.max(0, questions.length - answered),
    };
  }, [answers, questions]);

  function updateAnswer(qid: number, patch: Partial<AnswerState>) {
    setAnswers((prev) => {
      const cur = prev[qid] || { selected_option: null, is_doubtful: false };
      const next = { ...prev, [qid]: { ...cur, ...patch } };
      setDirtyIds((dPrev) => {
        const nextDirty = dPrev.includes(qid) ? dPrev : [...dPrev, qid];
        persistLocalDraft(next, nextDirty);
        return nextDirty;
      });
      return next;
    });
  }

  const subtestCounts = useMemo(() => {
    const counts = { TWK: 0, TIU: 0, TKP: 0 };
    for (const q of questions) {
      if (q.subtest === "TWK") counts.TWK += 1;
      else if (q.subtest === "TIU") counts.TIU += 1;
      else if (q.subtest === "TKP") counts.TKP += 1;
    }
    return counts;
  }, [questions]);

  const hasSubtestTabs =
    questions.length > 30 &&
    subtestCounts.TWK > 0 &&
    subtestCounts.TIU > 0 &&
    subtestCounts.TKP > 0;

  const visibleNavQuestions = useMemo(() => {
    const mapped = questions.map((q, idx) => ({ q, idx }));
    if (!hasSubtestTabs || navSubtest === "ALL") return mapped;
    return mapped.filter(({ q }) => q.subtest === navSubtest);
  }, [hasSubtestTabs, navSubtest, questions]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <RegionSkeleton rows={4} />
      </div>
    );
  }

  if (error || !session || !currentQuestion) {
    return (
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        <RegionError message={error || "Sesi ujian tidak ditemukan."} onRetry={loadSession} />
      </div>
    );
  }

  const curAns = answers[currentQuestion.id] || {
    selected_option: null,
    is_doubtful: false,
  };
  const isTimeLow = (remainingSec ?? 999) <= 300;

  const navSummary = (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge variant="success-light" className="tabular-nums">
          Dijawab: {stats.answered}
        </Badge>
        <Badge variant="warning-light" className="tabular-nums">
          Ragu: {stats.doubtful}
        </Badge>
        <Badge variant="outline" className="tabular-nums">
          Kosong: {stats.unanswered}
        </Badge>
      </div>

      {hasSubtestTabs ? (
        <div className="grid grid-cols-4 gap-1">
          {(["ALL", "TWK", "TIU", "TKP"] as const).map((tab) => (
            <Button
              key={tab}
              type="button"
              size="xs"
              variant={navSubtest === tab ? "default" : "outline"}
              onClick={() => setNavSubtest(tab)}
            >
              {tab === "ALL" ? "Semua" : tab}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );

  const renderNavButton = (q: AttemptSession["questions"][number], idx: number) => {
    const a = answers[q.id];
    const isCurrent = idx === currentIndex;
    const isAnswered = Boolean(a?.selected_option);
    const isDoubtful = Boolean(a?.is_doubtful);

    return (
      <Button
        key={q.id}
        type="button"
        size="default"
        variant={isCurrent ? "default" : isAnswered ? "secondary" : "outline"}
        className={cn(
          "w-full px-0 tabular-nums",
          !isCurrent &&
            isDoubtful &&
            "border-warning text-warning-foreground dark:border-warning/50 dark:text-warning",
          !isCurrent &&
            isAnswered &&
            !isDoubtful &&
            "border-success/40 bg-success/10 text-success-foreground dark:border-success/25 dark:bg-success/15 dark:text-success"
        )}
        aria-label={`Soal nomor ${q.seq_no}`}
        aria-current={isCurrent ? "location" : undefined}
        onClick={() => {
          setCurrentIndex(idx);
          setDrawerOpen(false);
        }}
      >
        {q.seq_no}
      </Button>
    );
  };

  const navGrid =
    navSubtest === "ALL" && questions.length > 65 ? (
      <div className="flex flex-col gap-5">
        {[
          { label: "TWK (No. 1–30)", items: visibleNavQuestions.filter(({ q }) => q.seq_no <= 30) },
          {
            label: "TIU (No. 31–65)",
            items: visibleNavQuestions.filter(({ q }) => q.seq_no >= 31 && q.seq_no <= 65),
          },
          { label: "TKP (No. 66–110)", items: visibleNavQuestions.filter(({ q }) => q.seq_no >= 66) },
        ]
          .filter((grp) => grp.items.length > 0)
          .map((grp) => (
            <div key={grp.label} className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">{grp.label}</span>
              <div className="grid grid-cols-5 gap-2">
                {grp.items.map(({ q, idx }) => renderNavButton(q, idx))}
              </div>
            </div>
          ))}
      </div>
    ) : (
      <div className="grid grid-cols-5 gap-2">
        {visibleNavQuestions.map(({ q, idx }) => renderNavButton(q, idx))}
      </div>
    );

  return (
    <div className="min-h-screen bg-background">
      {/* Sticky Exam Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate text-sm font-semibold text-foreground">
              {session.assessment_title}
            </span>
            <Badge
              variant={syncing || dirtyIds.length > 0 ? "warning-light" : "success-light"}
              className="hidden sm:inline-flex"
            >
              {syncing ? "Menyimpan..." : dirtyIds.length > 0 ? "Belum tersinkron" : "Tersimpan"}
            </Badge>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge
              variant={isTimeLow ? "destructive-light" : "primary-light"}
              className="tabular-nums"
            >
              <Clock className="size-3" aria-hidden="true" />
              {remainingSec !== null ? formatHMS(remainingSec) : "--:--"}
            </Badge>

            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="lg:hidden"
                    aria-label="Buka daftar nomor soal"
                  />
                }
              >
                <LayoutGrid className="size-3.5" aria-hidden="true" />
                <span className="tabular-nums">
                  {currentQuestion.seq_no}/{questions.length}
                </span>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="flex w-80 flex-col gap-0 overflow-hidden p-0 sm:w-96"
              >
                <SheetHeader className="border-b border-border px-4 py-3.5 pr-12">
                  <SheetTitle>Navigasi Soal ({questions.length})</SheetTitle>
                </SheetHeader>
                <div className="border-b border-border bg-muted/30 px-4 py-3">
                  {navSummary}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">{navGrid}</div>
              </SheetContent>
            </Sheet>

            <AlertDialog
              open={finishOpen}
              onOpenChange={(next) => {
                if (!submitting) setFinishOpen(next);
              }}
            >
              <AlertDialogTrigger render={<Button type="button" size="sm" />}>
                Selesai
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Selesaikan Ujian Sekarang?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Anda telah menjawab{" "}
                    <strong className="tabular-nums">{stats.answered}</strong> dari{" "}
                    <strong className="tabular-nums">{questions.length}</strong> soal (
                    <strong className="tabular-nums">{stats.unanswered}</strong> kosong,{" "}
                    <strong className="tabular-nums">{stats.doubtful}</strong> ragu-ragu). Setelah
                    diselesaikan, jawaban tidak dapat diubah.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={submitting}>Kembali Ujian</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={submitting}
                    onClick={(e) => {
                      e.preventDefault();
                      void submitExam(false);
                    }}
                  >
                    {submitting ? "Memproses..." : "Ya, Selesaikan"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!noticeAcked ? (
        <div className="mx-auto max-w-2xl px-4 py-12">
          <RegionSkeleton rows={3} />
        </div>
      ) : (
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-3 py-4 sm:px-6 lg:grid-cols-12">
        {syncFailed ? (
          <div className="lg:col-span-12">
            <Alert variant="warning" role="status" aria-live="polite">
              <AlertTriangle aria-hidden="true" />
              <AlertTitle>Koneksi sinkronisasi terganggu</AlertTitle>
              <AlertDescription>
                Jawaban Anda tetap tersimpan aman di perangkat ini dan akan dikirim otomatis
                saat koneksi kembali.
              </AlertDescription>
              <AlertAction>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={syncing}
                  onClick={() => void flushAnswers()}
                >
                  {syncing ? "Menyimpan..." : "Sinkronkan Sekarang"}
                </Button>
              </AlertAction>
            </Alert>
          </div>
        ) : null}

        <div className="lg:col-span-8 min-w-0">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Badge variant="primary-light" className="tabular-nums">
                  Soal No. {currentQuestion.seq_no} / {questions.length}
                </Badge>
                <Badge variant="outline">{currentQuestion.subtest}</Badge>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!curAns.selected_option}
                onClick={() => updateAnswer(currentQuestion.id, { selected_option: null })}
              >
                <Eraser className="size-3.5" aria-hidden="true" />
                Kosongkan
              </Button>
            </CardHeader>

            <CardContent className="flex flex-col gap-4 pt-4">
              <RichText
                content={currentQuestion.question_text}
                className="text-sm leading-relaxed text-foreground"
              />

              {currentQuestion.question_images && currentQuestion.question_images.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {currentQuestion.question_images.map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Gambar soal ${currentQuestion.seq_no}`}
                      loading="lazy"
                      className="max-h-72 max-w-full rounded-lg border border-border object-contain"
                    />
                  ))}
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                {(currentQuestion.options || []).map((opt) => {
                  const isSelected = curAns.selected_option === opt.key;
                  const hasImages = opt.images && opt.images.length > 0;
                  const showText = !(hasImages && opt.text === opt.key);

                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        updateAnswer(currentQuestion.id, { selected_option: opt.key })
                      }
                      className={cn(
                        "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors motion-reduce:transition-none",
                        isSelected
                          ? "border-primary bg-primary/5 text-foreground"
                          : "border-border bg-card hover:bg-muted/50"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-muted/40 text-foreground"
                        )}
                      >
                        {opt.key}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        {showText ? (
                          <RichText content={opt.text} className="text-sm leading-relaxed" />
                        ) : null}
                        {hasImages ? (
                          <div className="flex flex-wrap gap-2">
                            {opt.images!.map((src, i) => (
                              <img
                                key={i}
                                src={src}
                                alt={`Opsi ${opt.key}`}
                                loading="lazy"
                                className="max-h-40 rounded-md border border-border object-contain"
                              />
                            ))}
                          </div>
                        ) : null}
                      </div>
                      {isSelected ? (
                        <CheckCircle2
                          className="mt-1 size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </CardContent>

            <CardFooter className="flex flex-col gap-2.5 border-t border-border pt-3 sm:flex-row-reverse sm:items-center sm:justify-between">
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-11"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Sebelumnya
                </Button>

                <Button
                  type="button"
                  size="lg"
                  className="h-11"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                  }
                >
                  Selanjutnya
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>

              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <Button
                  type="button"
                  variant={curAns.is_doubtful ? "secondary" : "outline"}
                  size="sm"
                  onClick={() =>
                    updateAnswer(currentQuestion.id, { is_doubtful: !curAns.is_doubtful })
                  }
                >
                  <Flag className="size-3.5" aria-hidden="true" />
                  {curAns.is_doubtful ? "Ragu (Aktif)" : "Ragu-Ragu"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                >
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Soal Rusak
                </Button>
              </div>
            </CardFooter>
          </Card>
        </div>

        {/* Desktop Question Number Sidebar */}
        <div className="hidden lg:block lg:col-span-4">
          <Card size="sm" className="sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col">
            <CardHeader className="gap-2.5 border-b border-border pb-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Navigasi Soal</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {questions.length} Nomor
                </span>
              </div>
              {navSummary}
            </CardHeader>
            <CardContent className="min-h-0 flex-1 overflow-y-auto pt-3">
              {navGrid}
            </CardContent>
          </Card>
        </div>
      </div>
      )}

      <PreExamReportNoticeDialog
        open={!noticeAcked}
        onAcknowledge={() => {
          try {
            sessionStorage.setItem(`jadicasn_report_notice_${attemptUUID}`, "1");
          } catch {
            // ignore storage errors
          }
          setNoticeAcked(true);
        }}
      />

      <QuestionReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        questionId={currentQuestion.id}
        seqNo={currentQuestion.seq_no}
        attemptUUID={attemptUUID}
      />
    </div>
  );
}

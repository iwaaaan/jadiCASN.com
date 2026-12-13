import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  LayoutGrid,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ReviewResponse } from "@/types/api";
import { QuestionReportDialog } from "@/components/QuestionReportDialog";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import { RichText } from "@/components/RichText";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ReviewPage({
  attemptUUID,
  onStartSlug,
}: {
  attemptUUID: string;
  onStartSlug: (slug: string) => Promise<void>;
}) {
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "wrong">("all");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [retesting, setRetesting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<ReviewResponse>(
        `/attempts/${encodeURIComponent(attemptUUID)}/review`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat pembahasan.");
    } finally {
      setLoading(false);
    }
  }, [attemptUUID]);

  useEffect(() => {
    void load();
  }, [load]);

  const allQuestions = data?.questions || [];

  const filteredIndices = useMemo(() => {
    if (filter === "all") return allQuestions.map((_, i) => i);
    return allQuestions
      .map((q, i) => ({ q, i }))
      .filter(({ q }) => !q.selected_option || q.score_awarded < q.max_score)
      .map(({ i }) => i);
  }, [allQuestions, filter]);

  const activeIdx = filteredIndices.includes(currentIdx)
    ? currentIdx
    : (filteredIndices[0] ?? 0);
  const activeQuestion = allQuestions[activeIdx];

  const posInFiltered = filteredIndices.indexOf(activeIdx);
  const prevFilteredIdx = posInFiltered > 0 ? filteredIndices[posInFiltered - 1] : -1;
  const nextFilteredIdx =
    posInFiltered >= 0 && posInFiltered < filteredIndices.length - 1
      ? filteredIndices[posInFiltered + 1]
      : -1;

  async function handleRetest(slug: string) {
    setRetesting(true);
    try {
      await onStartSlug(slug);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memulai ulang.");
      setRetesting(false);
    }
  }

  if (loading) return <RegionSkeleton rows={4} />;
  if (error || !data) {
    return <RegionError message={error || "Pembahasan tidak tersedia."} onRetry={load} />;
  }

  const s = data.summary;

  const navGrid = (
    <div className="grid grid-cols-5 gap-2">
      {filteredIndices.map((idx) => {
        const item = allQuestions[idx];
        const isCurrent = idx === activeIdx;
        const isPerfect = item.selected_option && item.score_awarded === item.max_score;
        const isWrong = item.selected_option && item.score_awarded < item.max_score;

        return (
          <Button
            key={item.id}
            type="button"
            size="default"
            variant={isCurrent ? "default" : "outline"}
            className={cn(
              "w-full px-0 tabular-nums",
              !isCurrent &&
                isPerfect &&
                "border-success/40 bg-success/10 text-success-foreground dark:border-success/25 dark:bg-success/15 dark:text-success",
              !isCurrent &&
                isWrong &&
                "border-destructive/40 bg-destructive/10 text-destructive-foreground dark:border-destructive/25 dark:bg-destructive/15 dark:text-destructive"
            )}
            onClick={() => {
              setCurrentIdx(idx);
              setDrawerOpen(false);
            }}
          >
            {item.seq_no}
          </Button>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Summary Header Card */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={s.passed_pg ? "success-light" : "destructive-light"}>
                {s.passed_pg ? "LULUS PASSING GRADE" : "BELUM LULUS PASSING GRADE"}
              </Badge>
              <Badge variant="primary-light">
                {s.is_official_ranking ? "Percobaan Resmi #1" : "Latihan Re-Test"}
              </Badge>
            </div>
            <CardTitle>{s.assessment_title}</CardTitle>
            <CardDescription className="tabular-nums">
              Durasi pengerjaan: {formatDuration(s.duration_used_seconds)}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href={`#/peringkat/${encodeURIComponent(s.assessment_slug)}`} />}
            >
              <Award className="size-3.5" aria-hidden="true" />
              Peringkat
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={retesting}
              onClick={() => void handleRetest(s.assessment_slug)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {retesting ? "Menyiapkan..." : "Ulangi (Re-Test)"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">Total Skor</span>
            <span className="text-xl font-semibold tabular-nums">
              {s.score_total}{" "}
              <span className="text-xs font-normal text-muted-foreground">/ {s.max_score}</span>
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">TWK (PG {s.pg_twk})</span>
            <span className="text-xl font-semibold tabular-nums">{s.score_twk}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">TIU (PG {s.pg_tiu})</span>
            <span className="text-xl font-semibold tabular-nums">{s.score_tiu}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">TKP (PG {s.pg_tkp})</span>
            <span className="text-xl font-semibold tabular-nums">{s.score_tkp}</span>
          </div>
        </CardContent>
      </Card>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={filter}
          onValueChange={(val) => setFilter(val as "all" | "wrong")}
        >
          <TabsList>
            <TabsTrigger value="all">Semua Soal ({allQuestions.length})</TabsTrigger>
            <TabsTrigger value="wrong">Salah / Kosong</TabsTrigger>
          </TabsList>
        </Tabs>

        {filteredIndices.length > 0 ? (
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetTrigger
              render={
                <Button type="button" variant="outline" size="sm" className="lg:hidden" />
              }
            >
              <LayoutGrid className="size-3.5" aria-hidden="true" />
              Daftar Soal ({filteredIndices.length})
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-80 flex-col gap-0 overflow-hidden p-0 sm:w-96"
            >
              <SheetHeader className="border-b border-border px-4 py-3.5 pr-12">
                <SheetTitle>Daftar Soal ({filteredIndices.length})</SheetTitle>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">{navGrid}</div>
            </SheetContent>
          </Sheet>
        ) : null}
      </div>

      {/* Question & Explanation */}
      {!activeQuestion ? (
        <RegionEmpty
          icon={<CheckCircle2 className="size-5" aria-hidden="true" />}
          title="Tidak ada soal yang salah atau kosong"
          description="Semua soal pada sesi ini dijawab dengan poin maksimal."
          actionLabel="Tampilkan Semua Soal"
          onAction={() => setFilter("all")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 min-w-0">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="primary-light" className="tabular-nums">
                    No. {activeQuestion.seq_no}
                  </Badge>
                  <Badge variant="outline">{activeQuestion.subtest}</Badge>
                  <Badge
                    variant={
                      activeQuestion.score_awarded === activeQuestion.max_score
                        ? "success-light"
                        : "warning-light"
                    }
                    className="tabular-nums"
                  >
                    +{activeQuestion.score_awarded} / {activeQuestion.max_score}
                  </Badge>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                >
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Lapor Bug
                </Button>
              </CardHeader>

              <CardContent className="flex flex-col gap-4 pt-4">
                <RichText
                  content={activeQuestion.question_text}
                  className="text-sm leading-relaxed"
                />

                {activeQuestion.question_images && activeQuestion.question_images.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {activeQuestion.question_images.map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt={`Gambar soal ${activeQuestion.seq_no}`}
                        loading="lazy"
                        className="max-h-72 max-w-full rounded-lg border border-border object-contain"
                      />
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-col gap-2">
                  {(activeQuestion.options || []).map((opt) => {
                    const isUserPick = activeQuestion.selected_option === opt.key;
                    const isBest = activeQuestion.best_option === opt.key;
                    const hasImages = opt.images && opt.images.length > 0;
                    const showText = !(hasImages && opt.text === opt.key);

                    return (
                      <div
                        key={opt.key}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm",
                          isBest
                            ? "border-success/50 bg-success/10 dark:border-success/30 dark:bg-success/15"
                            : isUserPick
                              ? "border-destructive/50 bg-destructive/10 dark:border-destructive/30 dark:bg-destructive/15"
                              : "border-border bg-card"
                        )}
                      >
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-background text-xs font-semibold">
                          {opt.key}
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            {showText ? (
                              <RichText content={opt.text} className="text-sm leading-relaxed" />
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge
                                variant={opt.score_weight === 5 ? "success-light" : "outline"}
                                className="tabular-nums"
                              >
                                +{opt.score_weight ?? 0} poin
                              </Badge>
                              {isUserPick ? (
                                isBest ? (
                                  <CheckCircle2
                                    className="size-4 text-success-foreground dark:text-success"
                                    aria-label="Pilihan Anda benar"
                                  />
                                ) : (
                                  <XCircle
                                    className="size-4 text-destructive-foreground dark:text-destructive"
                                    aria-label="Pilihan Anda"
                                  />
                                )
                              ) : null}
                            </div>
                          </div>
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
                      </div>
                    );
                  })}
                </div>

                <Card size="sm" className="bg-muted/40">
                  <CardHeader>
                    <CardTitle>
                      Pembahasan Lengkap (Kunci Terbaik: Opsi {activeQuestion.best_option})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <RichText
                      content={
                        activeQuestion.explanation_text || "Pembahasan belum tersedia."
                      }
                      className="text-sm leading-relaxed"
                    />
                    {activeQuestion.explanation_images &&
                    activeQuestion.explanation_images.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        {activeQuestion.explanation_images.map((src, i) => (
                          <img
                            key={i}
                            src={src}
                            alt={`Gambar pembahasan ${activeQuestion.seq_no}`}
                            loading="lazy"
                            className="max-h-72 max-w-full rounded-lg border border-border object-contain"
                          />
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </CardContent>

              <CardFooter className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={prevFilteredIdx < 0}
                  onClick={() => setCurrentIdx(prevFilteredIdx)}
                >
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={nextFilteredIdx < 0}
                  onClick={() => setCurrentIdx(nextFilteredIdx)}
                >
                  Selanjutnya
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Button>
              </CardFooter>
            </Card>
          </div>

          <div className="hidden lg:block lg:col-span-4">
            <Card size="sm" className="sticky top-20">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Daftar Soal</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {filteredIndices.length} Nomor
                  </span>
                </div>
              </CardHeader>
              <CardContent className="max-h-[calc(100vh-11rem)] overflow-y-auto">
                {navGrid}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeQuestion ? (
        <QuestionReportDialog
          open={reportOpen}
          onOpenChange={setReportOpen}
          questionId={activeQuestion.id}
          seqNo={activeQuestion.seq_no}
          attemptUUID={attemptUUID}
        />
      ) : null}
    </div>
  );
}

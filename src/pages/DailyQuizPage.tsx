import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Play, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import type { AssessmentItem } from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { RegionError, RegionSkeleton } from "@/components/RegionState";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function getDailyQuizDescription(slug: string): string {
  if (slug.startsWith("daily-twk-")) {
    return "Latihan harian khusus Tes Wawasan Kebangsaan (TWK): Pancasila, UUD 1945, NKRI, Bhinneka Tunggal Ika, dan Bela Negara.";
  }
  if (slug.startsWith("daily-tiu-")) {
    return "Latihan harian khusus Tes Intelegensia Umum (TIU): penalaran verbal, numerik berhitung, silogisme, dan figural.";
  }
  return "Latihan harian ringkas mencakup kombinasi soal TWK, TIU, dan TKP. Percobaan pertama Anda hari ini dicatat pada Peringkat Harian, dan Anda tetap bebas mengulang (re-test).";
}

export function DailyQuizPage({
  onStartSlug,
}: {
  onStartSlug: (slug: string) => Promise<void>;
}) {
  const [quizzes, setQuizzes] = useState<AssessmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startingSlug, setStartingSlug] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<AssessmentItem[]>("/daily-quizzes/today");
      setQuizzes(res || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat Kuis Harian.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <RegionSkeleton rows={3} />;
  if (error || quizzes.length === 0) {
    return <RegionError message={error || "Kuis harian belum tersedia."} onRetry={load} />;
  }

  async function handleStart(slug: string) {
    setStartingSlug(slug);
    try {
      await onStartSlug(slug);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memulai kuis.");
    } finally {
      setStartingSlug(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      {quizzes.map((dq) => {
        const isStarting = startingSlug === dq.slug;
        return (
          <Card key={dq.slug}>
            <CardHeader>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <Badge variant="info-light">RESET HARIAN 00:00 WIB</Badge>
                <Badge variant="primary-light">
                  {dq.question_count} Soal • {Math.round(dq.duration_seconds / 60)} Menit
                </Badge>
              </div>
              <CardTitle>{dq.title}</CardTitle>
              <CardDescription>{getDailyQuizDescription(dq.slug)}</CardDescription>
            </CardHeader>

            {dq.official_score !== undefined && dq.official_score !== null ? (
              <CardContent className="flex flex-col gap-4">
                <Alert variant="success">
                  <CheckCircle2 aria-hidden="true" />
                  <AlertTitle>Sudah Dikerjakan Hari Ini</AlertTitle>
                  <AlertDescription>
                    Skor resmi Anda adalah{" "}
                    <strong className="tabular-nums">{dq.official_score}</strong> ({dq.attempt_count}x
                    pengerjaan).
                  </AlertDescription>
                </Alert>
              </CardContent>
            ) : null}

            <CardFooter className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {dq.active_attempt_uuid ? (
                <Button
                  nativeButton={false}
                  size="sm"
                  render={<a href={`#/ujian/${dq.active_attempt_uuid}`} />}
                >
                  <Play className="size-3.5" aria-hidden="true" />
                  Lanjutkan Sesi Aktif
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={isStarting}
                  onClick={() => void handleStart(dq.slug)}
                >
                  {dq.attempt_count > 0 ? (
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Sparkles className="size-3.5" aria-hidden="true" />
                  )}
                  {isStarting
                    ? "Menyiapkan..."
                    : dq.attempt_count > 0
                      ? "Ulangi sebagai Latihan (Re-Test)"
                      : "Mulai Kuis Harian Sekarang"}
                </Button>
              )}

              {dq.last_completed_uuid ? (
                <Button
                  nativeButton={false}
                  variant="outline"
                  size="sm"
                  render={<a href={`#/pembahasan/${dq.last_completed_uuid}`} />}
                >
                  Pembahasan Terakhir
                </Button>
              ) : null}

              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                render={<a href={`#/peringkat/${encodeURIComponent(dq.slug)}`} />}
              >
                <Award className="size-3.5" aria-hidden="true" />
                Peringkat Hari Ini
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}

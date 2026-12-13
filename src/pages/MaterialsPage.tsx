import { useCallback, useEffect, useState } from "react";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { MaterialItem, MaterialsResponse } from "@/types/api";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const SUBTEST_LABELS: Record<string, string> = {
  INTRO: "Pengantar & Strategi SKD",
  TWK: "Tes Wawasan Kebangsaan (TWK HOTS)",
  TIU: "Tes Intelegensi Umum (TIU)",
  TKP: "Tes Karakteristik Pribadi (TKP)",
};

export function MaterialsPage() {
  const [data, setData] = useState<MaterialsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<MaterialsResponse>("/materials");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat materi SKD.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <RegionSkeleton rows={4} />;
  if (error || !data) {
    return <RegionError message={error || "Materi tidak tersedia."} onRetry={load} />;
  }

  const groups: Record<string, MaterialItem[]> = {};
  for (const item of data.items || []) {
    if (!groups[item.subtest]) groups[item.subtest] = [];
    groups[item.subtest].push(item);
  }

  const orderedKeys = ["INTRO", "TWK", "TIU", "TKP"].filter((k) => groups[k]?.length);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Materi SKD CPNS HOTS</CardTitle>
            <CardDescription>
              Rangkuman konsep inti, rumus cepat, &amp; jebakan soal TWK, TIU, TKP
            </CardDescription>
          </div>
          <Badge variant="success-light" className="tabular-nums">
            Progres: {data.completed_topics} / {data.total_topics} ({data.progress_percent}%)
          </Badge>
        </CardHeader>
        <CardContent>
          <Progress value={Math.min(100, Math.max(0, data.progress_percent))} />
        </CardContent>
      </Card>

      {orderedKeys.length === 0 ? (
        <RegionEmpty
          icon={<BookOpen className="size-5" aria-hidden="true" />}
          title="Materi belum tersedia"
          description="Belum ada topik materi yang dipublikasikan saat ini."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {orderedKeys.map((k) => (
            <Frame key={k}>
              <FrameHeader>
                <FrameTitle>{SUBTEST_LABELS[k] || k}</FrameTitle>
                <FrameDescription>{groups[k].length} topik tersedia</FrameDescription>
              </FrameHeader>
              <FramePanel>
                <div className="flex flex-col divide-y divide-border">
                  {groups[k].map((m) => (
                    <a
                      key={m.slug}
                      href={`#/materi/${encodeURIComponent(m.slug)}`}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between motion-reduce:transition-none rounded-lg px-2 -mx-2"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-xs text-muted-foreground">{m.module_title}</span>
                        <span className="text-sm font-medium text-foreground">{m.topic_title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {m.is_completed ? (
                          <Badge variant="success-light">
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            Selesai
                          </Badge>
                        ) : (
                          <Badge variant="outline">{m.read_minutes} mnt baca</Badge>
                        )}
                      </div>
                    </a>
                  ))}
                </div>
              </FramePanel>
            </Frame>
          ))}
        </div>
      )}
    </div>
  );
}

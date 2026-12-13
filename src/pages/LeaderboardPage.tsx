import { useCallback, useEffect, useMemo, useState } from "react";
import { type ColumnDef, useTable } from "@tanstack/react-table";
import { Award, Info } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import type {
  AssessmentItem,
  LeaderboardEntry,
  LeaderboardResponse,
} from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import {
  DataGrid,
  type DataGridFeatures,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

export function LeaderboardPage({
  targetSlug,
  onSelectSlug,
}: {
  targetSlug?: string;
  onSelectSlug: (slug: string) => void;
}) {
  const [options, setOptions] = useState<AssessmentItem[]>([]);
  const [activeSlug, setActiveSlug] = useState(targetSlug || "");
  const [lb, setLb] = useState<LeaderboardResponse | null>(null);
  const [loadingOpts, setLoadingOpts] = useState(true);
  const [loadingLb, setLoadingLb] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      setLoadingOpts(true);
      setError("");
      try {
        const [tryouts, dailyQuiz] = await Promise.all([
          apiRequest<AssessmentItem[]>("/tryouts"),
          apiRequest<AssessmentItem>("/daily-quiz/today").catch(() => null),
        ]);
        if (!active) return;
        const merged: AssessmentItem[] = [];
        if (dailyQuiz) merged.push(dailyQuiz);
        for (const t of tryouts || []) merged.push(t);
        setOptions(merged);
        if (!targetSlug && merged.length > 0) {
          setActiveSlug(merged[0].slug);
        } else if (targetSlug) {
          setActiveSlug(targetSlug);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Gagal memuat daftar paket.");
      } finally {
        if (active) setLoadingOpts(false);
      }
    }
    void loadOptions();
    return () => {
      active = false;
    };
  }, [targetSlug]);

  const loadLeaderboard = useCallback(async (slug: string) => {
    if (!slug) return;
    setLoadingLb(true);
    setError("");
    try {
      const res = await apiRequest<LeaderboardResponse>(
        `/assessments/${encodeURIComponent(slug)}/leaderboard`
      );
      setLb(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat peringkat.");
    } finally {
      setLoadingLb(false);
    }
  }, []);

  useEffect(() => {
    if (activeSlug) {
      void loadLeaderboard(activeSlug);
    }
  }, [activeSlug, loadLeaderboard]);

  const columns = useMemo<ColumnDef<DataGridFeatures, LeaderboardEntry>[]>(
    () => [
      {
        accessorKey: "rank",
        header: ({ column }) => <DataGridColumnHeader title="Rank" column={column} />,
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">#{row.original.rank}</span>
        ),
        meta: { skeleton: <Skeleton className="h-4 w-10" /> },
      },
      {
        accessorKey: "display_name",
        header: ({ column }) => <DataGridColumnHeader title="Peserta" column={column} />,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground">{row.original.display_name}</span>
            {row.original.is_current_user ? (
              <Badge variant="primary-light">Anda</Badge>
            ) : null}
          </div>
        ),
        meta: { skeleton: <Skeleton className="h-4 w-36" /> },
      },
      {
        accessorKey: "score_twk",
        header: "TWK",
        meta: {
          headerClassName: "text-end",
          cellClassName: "text-end tabular-nums",
          skeleton: <Skeleton className="ml-auto h-4 w-10" />,
        },
      },
      {
        accessorKey: "score_tiu",
        header: "TIU",
        meta: {
          headerClassName: "text-end",
          cellClassName: "text-end tabular-nums",
          skeleton: <Skeleton className="ml-auto h-4 w-10" />,
        },
      },
      {
        accessorKey: "score_tkp",
        header: "TKP",
        meta: {
          headerClassName: "text-end",
          cellClassName: "text-end tabular-nums",
          skeleton: <Skeleton className="ml-auto h-4 w-10" />,
        },
      },
      {
        accessorKey: "score_total",
        header: ({ column }) => <DataGridColumnHeader title="Total" column={column} />,
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">{row.original.score_total}</span>
        ),
        meta: {
          headerClassName: "text-end [&>div]:justify-end",
          cellClassName: "text-end tabular-nums",
          skeleton: <Skeleton className="ml-auto h-4 w-12" />,
        },
      },
      {
        accessorKey: "passed_pg",
        header: "Status PG",
        cell: ({ row }) => (
          <Badge variant={row.original.passed_pg ? "success-light" : "destructive-light"}>
            {row.original.passed_pg ? "Lulus PG" : "Belum Lulus"}
          </Badge>
        ),
        meta: { skeleton: <Skeleton className="h-5 w-20" /> },
      },
      {
        accessorKey: "duration_used_seconds",
        header: "Durasi",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDuration(row.original.duration_used_seconds)}
          </span>
        ),
        meta: {
          headerClassName: "text-end",
          cellClassName: "text-end tabular-nums",
          skeleton: <Skeleton className="ml-auto h-4 w-14" />,
        },
      },
    ],
    []
  );

  const optionItems = useMemo(() => {
    const map: Record<string, string> = {};
    for (const opt of options) {
      map[opt.slug] = opt.title;
    }
    return map;
  }, [options]);

  const entries = lb?.entries || [];
  const table = useTable({
    features: dataGridFeatures,
    data: entries,
    columns,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 20 },
    },
  });

  if (loadingOpts) return <RegionSkeleton rows={3} />;
  if (error && options.length === 0) {
    return <RegionError message={error} onRetry={() => window.location.reload()} />;
  }
  if (options.length === 0) {
    return (
      <RegionEmpty
        icon={<Award className="size-5" aria-hidden="true" />}
        title="Belum ada paket ujian"
        description="Belum ada paket tryout untuk ditampilkan peringkatnya."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {lb?.my_rank ? (
        <Alert variant="success">
          <Award aria-hidden="true" />
          <AlertTitle>Posisi Resmi Anda</AlertTitle>
          <AlertDescription>
            Peringkat <strong className="tabular-nums">#{lb.my_rank.rank}</strong> dari{" "}
            <strong className="tabular-nums">{lb.total_participants}</strong> peserta dengan
            Skor Total <strong className="tabular-nums">{lb.my_rank.score_total}</strong>.
          </AlertDescription>
        </Alert>
      ) : lb ? (
        <Alert variant="info">
          <Info aria-hidden="true" />
          <AlertTitle>Belum Terdaftar di Peringkat</AlertTitle>
          <AlertDescription>
            Anda belum menyelesaikan percobaan pertama pada paket ini.
          </AlertDescription>
        </Alert>
      ) : null}

      <Frame>
        <FrameHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <FrameTitle>Peringkat Global Nasional</FrameTitle>
            <FrameDescription>
              Hanya percobaan pertama • Urutan: Lulus PG → Total → TKP → TIU → TWK → Tercepat
            </FrameDescription>
          </div>

          <Select
            items={optionItems}
            value={activeSlug}
            onValueChange={(val) => {
              if (!val) return;
              setActiveSlug(val);
              onSelectSlug(val);
            }}
          >
            <SelectTrigger size="sm" className="w-full sm:w-72" aria-label="Pilih paket ujian">
              <SelectValue placeholder="Pilih paket ujian" />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem key={opt.slug} value={opt.slug}>
                  {opt.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FrameHeader>

        {/* Mobile Card List (no horizontal clipping) */}
        <div className="md:hidden">
          <FramePanel>
            {loadingLb ? (
              <div className="flex flex-col gap-3" role="status" aria-label="Memuat peringkat">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-20 w-full rounded-lg" />
              </div>
            ) : error ? (
              <RegionError message={error} onRetry={() => loadLeaderboard(activeSlug)} />
            ) : entries.length === 0 ? (
              <RegionEmpty
                icon={<Award className="size-5" aria-hidden="true" />}
                title="Belum ada peserta"
                description="Jadilah peserta pertama yang menyelesaikan paket ini untuk masuk ke peringkat."
              />
            ) : (
              <div className="flex flex-col divide-y divide-border">
                {entries.map((e) => (
                  <div key={e.rank} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold tabular-nums">#{e.rank}</span>
                        <span className="truncate text-sm font-medium text-foreground">
                          {e.display_name}
                        </span>
                        {e.is_current_user ? <Badge variant="primary-light">Anda</Badge> : null}
                      </div>
                      <Badge variant={e.passed_pg ? "success-light" : "destructive-light"}>
                        {e.passed_pg ? "Lulus PG" : "Belum Lulus"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                      <span>
                        TWK {e.score_twk} • TIU {e.score_tiu} • TKP {e.score_tkp}
                      </span>
                      <span>
                        Total <strong className="text-foreground">{e.score_total}</strong> •{" "}
                        {formatDuration(e.duration_used_seconds)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </FramePanel>
        </div>

        {/* Desktop DataGrid */}
        <div className="hidden md:block">
          <DataGrid
            table={table}
            recordCount={entries.length}
            isLoading={loadingLb}
            tableClassNames={{ base: "min-w-[720px]" }}
            emptyMessage={
              error ? (
                <div className="p-4">
                  <RegionError message={error} onRetry={() => loadLeaderboard(activeSlug)} />
                </div>
              ) : (
                <RegionEmpty
                  icon={<Award className="size-5" aria-hidden="true" />}
                  title="Belum ada peserta"
                  description="Jadilah peserta pertama yang menyelesaikan paket ini untuk masuk ke peringkat."
                />
              )
            }
          >
            <FramePanel className="p-0">
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            </FramePanel>
            {entries.length > 0 ? (
              <FrameFooter>
                <DataGridPagination />
              </FrameFooter>
            ) : null}
          </DataGrid>
        </div>
      </Frame>
    </div>
  );
}

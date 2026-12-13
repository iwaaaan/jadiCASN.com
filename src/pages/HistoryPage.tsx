import { useCallback, useEffect, useMemo, useState } from "react";
import { type ColumnDef, useTable } from "@tanstack/react-table";
import { History, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatDateID } from "@/lib/format";
import type { HistoryResponse, RecentAttemptItem } from "@/types/api";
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
import { RegionEmpty, RegionError } from "@/components/RegionState";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

const MODE_LABELS: Record<string, string> = {
  all: "Semua Jenis",
  cat_tryout: "Tryout CAT",
  daily_quiz: "Kuis Harian",
};

const OFFICIAL_LABELS: Record<string, string> = {
  all: "Resmi + Re-Test",
  true: "Percobaan Resmi #1",
  false: "Latihan Re-Test",
};

export function HistoryPage({
  onStartSlug,
}: {
  onStartSlug: (slug: string) => Promise<void>;
}) {
  const [items, setItems] = useState<RecentAttemptItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [officialFilter, setOfficialFilter] = useState<string>("all");
  const [retestingSlug, setRetestingSlug] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ per_page: "50" });
      if (modeFilter !== "all") qs.set("mode", modeFilter);
      if (officialFilter !== "all") qs.set("official", officialFilter);
      const res = await apiRequest<HistoryResponse>(`/history?${qs.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat riwayat ujian.");
    } finally {
      setLoading(false);
    }
  }, [modeFilter, officialFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRetest = useCallback(
    async (slug: string) => {
      setRetestingSlug(slug);
      try {
        await onStartSlug(slug);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memulai ulang.");
        setRetestingSlug(null);
      }
    },
    [onStartSlug]
  );

  const columns = useMemo<ColumnDef<DataGridFeatures, RecentAttemptItem>[]>(
    () => [
      {
        accessorKey: "assessment_title",
        header: ({ column }) => (
          <DataGridColumnHeader title="Paket Latihan" column={column} />
        ),
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-medium text-foreground">
              {row.original.assessment_title}
            </span>
            <span className="text-xs text-muted-foreground">
              {row.original.mode === "daily_quiz" ? "Kuis Harian" : "Tryout CAT"}
            </span>
          </div>
        ),
        meta: { skeleton: <Skeleton className="h-4 w-44" /> },
      },
      {
        accessorKey: "is_official_ranking",
        header: ({ column }) => <DataGridColumnHeader title="Tipe Sesi" column={column} />,
        cell: ({ row }) => (
          <Badge variant={row.original.is_official_ranking ? "primary-light" : "outline"}>
            {row.original.is_official_ranking ? "Resmi #1" : "Re-Test"}
          </Badge>
        ),
        meta: { skeleton: <Skeleton className="h-5 w-20" /> },
      },
      {
        id: "breakdown",
        header: "Rincian",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            TWK {row.original.score_twk} • TIU {row.original.score_tiu} • TKP{" "}
            {row.original.score_tkp}
          </span>
        ),
        meta: { skeleton: <Skeleton className="h-4 w-36" /> },
      },
      {
        accessorKey: "score_total",
        header: ({ column }) => <DataGridColumnHeader title="Total" column={column} />,
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {row.original.score_total}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              / {row.original.max_score}
            </span>
          </span>
        ),
        meta: {
          headerClassName: "text-end [&>div]:justify-end",
          cellClassName: "text-end tabular-nums",
          skeleton: <Skeleton className="ml-auto h-4 w-16" />,
        },
      },
      {
        accessorKey: "passed_pg",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.passed_pg ? "success-light" : "destructive-light"}>
            {row.original.passed_pg ? "Lulus PG" : "Belum Lulus"}
          </Badge>
        ),
        meta: { skeleton: <Skeleton className="h-5 w-20" /> },
      },
      {
        accessorKey: "completed_at",
        header: ({ column }) => <DataGridColumnHeader title="Selesai" column={column} />,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatDateID(row.original.completed_at)}
          </span>
        ),
        meta: { skeleton: <Skeleton className="h-4 w-28" /> },
      },
      {
        id: "actions",
        header: "Aksi",
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href={`#/pembahasan/${row.original.uuid}`} />}
            >
              Pembahasan
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={retestingSlug === row.original.assessment_slug}
              onClick={() => void handleRetest(row.original.assessment_slug)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Ulangi
            </Button>
          </div>
        ),
        meta: {
          headerClassName: "text-end",
          cellClassName: "text-end",
          skeleton: <Skeleton className="ml-auto h-7 w-28" />,
        },
      },
    ],
    [handleRetest, retestingSlug]
  );

  const table = useTable({
    features: dataGridFeatures,
    data: items,
    columns,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 10 },
    },
  });

  return (
    <Frame>
      <FrameHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <FrameTitle>Riwayat Ujian &amp; Re-Test</FrameTitle>
          <FrameDescription className="tabular-nums">
            Total {total} sesi selesai tersimpan di akun Anda
          </FrameDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            items={MODE_LABELS}
            value={modeFilter}
            onValueChange={(v) => setModeFilter(v || "all")}
          >
            <SelectTrigger size="sm" className="w-36" aria-label="Filter jenis latihan">
              <SelectValue placeholder="Semua Jenis" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Jenis</SelectItem>
              <SelectItem value="cat_tryout">Tryout CAT</SelectItem>
              <SelectItem value="daily_quiz">Kuis Harian</SelectItem>
            </SelectContent>
          </Select>

          <Select
            items={OFFICIAL_LABELS}
            value={officialFilter}
            onValueChange={(v) => setOfficialFilter(v || "all")}
          >
            <SelectTrigger size="sm" className="w-44" aria-label="Filter tipe percobaan">
              <SelectValue placeholder="Resmi + Re-Test" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Resmi + Re-Test</SelectItem>
              <SelectItem value="true">Percobaan Resmi #1</SelectItem>
              <SelectItem value="false">Latihan Re-Test</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </FrameHeader>

      {/* Mobile Card List (no horizontal table clipping) */}
      <div className="md:hidden">
        <FramePanel>
          {loading ? (
            <div className="flex flex-col gap-3" role="status" aria-label="Memuat riwayat">
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ) : error ? (
            <RegionError message={error} onRetry={load} />
          ) : items.length === 0 ? (
            <RegionEmpty
              icon={<History className="size-5" aria-hidden="true" />}
              title="Belum ada riwayat ujian"
              description="Riwayat Kuis Harian maupun Tryout CAT yang Anda selesaikan akan tampil di sini."
              actionLabel="Buka Tryout CAT"
              onAction={() => {
                window.location.hash = "#/cat";
              }}
            />
          ) : (
            <div className="flex flex-col divide-y divide-border">
              {items.map((a) => (
                <div key={a.uuid} className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-sm font-medium text-foreground">
                        {a.assessment_title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {a.mode === "daily_quiz" ? "Kuis Harian" : "Tryout CAT"} •{" "}
                        {formatDateID(a.completed_at)}
                      </span>
                    </div>
                    <Badge variant={a.is_official_ranking ? "primary-light" : "outline"}>
                      {a.is_official_ranking ? "Resmi #1" : "Re-Test"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground tabular-nums">
                      TWK {a.score_twk} • TIU {a.score_tiu} • TKP {a.score_tkp}
                    </span>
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
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<a href={`#/pembahasan/${a.uuid}`} />}
                    >
                      Pembahasan
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={retestingSlug === a.assessment_slug}
                      onClick={() => void handleRetest(a.assessment_slug)}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Ulangi
                    </Button>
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
          recordCount={items.length}
          isLoading={loading}
          tableClassNames={{ base: "min-w-[780px]" }}
          emptyMessage={
            error ? (
              <div className="p-4">
                <RegionError message={error} onRetry={load} />
              </div>
            ) : (
              <RegionEmpty
                icon={<History className="size-5" aria-hidden="true" />}
                title="Belum ada riwayat ujian"
                description="Riwayat Kuis Harian maupun Tryout CAT yang Anda selesaikan akan tampil di sini."
                actionLabel="Buka Tryout CAT"
                onAction={() => {
                  window.location.hash = "#/cat";
                }}
              />
            )
          }
        >
          <FramePanel className="p-0">
            <DataGridScrollArea>
              <DataGridTable />
            </DataGridScrollArea>
          </FramePanel>
          {items.length > 0 ? (
            <FrameFooter>
              <DataGridPagination />
            </FrameFooter>
          ) : null}
        </DataGrid>
      </div>
    </Frame>
  );
}

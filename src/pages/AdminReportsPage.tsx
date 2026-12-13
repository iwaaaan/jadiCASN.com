import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatDateID } from "@/lib/format";
import type {
  AdminQuestionOption,
  AdminQuestionReportItem,
  AdminQuestionReportsResponse,
} from "@/types/api";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { RegionError, RegionSkeleton } from "@/components/RegionState";
import { RichText } from "@/components/RichText";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const REASON_LABELS: Record<string, string> = {
  gambar_rusak: "Gambar Rusak / Tidak Muncul",
  teks_typo: "Salah Ketik / Format Kacau",
  kunci_keliru: "Kunci / Bobot Keliru",
  bug_tampilan: "Bug Tampilan",
  lainnya: "Lainnya",
};

export function AdminReportsPage() {
  const [data, setData] = useState<AdminQuestionReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved" | "dismissed">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [editing, setEditing] = useState<AdminQuestionReportItem | null>(null);
  const [editSubtest, setEditSubtest] = useState("TWK");
  const [editQuestionText, setEditQuestionText] = useState("");
  const [editExplanationText, setEditExplanationText] = useState("");
  const [editOptions, setEditOptions] = useState<AdminQuestionOption[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "20",
        status: statusFilter,
      });
      if (query.trim()) {
        params.set("q", query.trim());
      }
      const res = await apiRequest<AdminQuestionReportsResponse>(
        `/admin/question-reports?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat laporan soal rusak.");
    } finally {
      setLoading(false);
    }
  }, [page, query, statusFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  function openEditor(item: AdminQuestionReportItem) {
    setEditing(item);
    setEditSubtest(item.question.subtest || "TWK");
    setEditQuestionText(item.question.question_text || "");
    setEditExplanationText(item.question.explanation_text || "");
    setEditOptions(
      (item.question.options || []).map((opt) => ({
        key: opt.key,
        text: opt.text,
        images: opt.images || [],
        score_weight: opt.score_weight,
      }))
    );
  }

  async function handleUpdateStatus(reportId: number, status: "open" | "resolved" | "dismissed") {
    setBusyId(reportId);
    try {
      await apiRequest(`/admin/question-reports/${reportId}`, {
        method: "PATCH",
        body: { status },
      });
      toast.success(
        status === "resolved"
          ? "Laporan ditandai selesai."
          : status === "dismissed"
          ? "Laporan diabaikan."
          : "Laporan dibuka kembali."
      );
      void loadReports();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status laporan.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (!editQuestionText.trim()) {
      toast.error("Teks soal tidak boleh kosong.");
      return;
    }
    setSavingEdit(true);
    try {
      await apiRequest(`/admin/questions/${editing.question_id}`, {
        method: "PATCH",
        body: {
          subtest: editSubtest,
          question_text: editQuestionText,
          explanation_text: editExplanationText,
          resolve_reports: true,
          options: editOptions.map((o) => ({
            key: o.key,
            text: o.text,
            score_weight: Number(o.score_weight) || 0,
          })),
        },
      });
      toast.success("Perbaikan soal disimpan dan laporan ditandai selesai.");
      setEditing(null);
      void loadReports();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan perbaikan soal.");
    } finally {
      setSavingEdit(false);
    }
  }

  const stats = data?.stats;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Laporan Soal Rusak &amp; Perbaikan
          </h1>
          <p className="text-sm text-muted-foreground">
            Tinjau laporan dari peserta, periksa teks/tabel/opsi soal, lalu perbaiki langsung atau tandai selesai.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadReports()}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Muat Ulang
        </Button>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Total Laporan</span>
              <span className="text-xl font-semibold tabular-nums">{stats?.total ?? "—"}</span>
            </div>
            <AlertTriangle className="size-4 text-muted-foreground" aria-hidden="true" />
          </FramePanel>
        </Frame>
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Menunggu</span>
              <span className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {stats?.open ?? "—"}
              </span>
            </div>
            <Clock className="size-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </FramePanel>
        </Frame>
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Selesai</span>
              <span className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats?.resolved ?? "—"}
              </span>
            </div>
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </FramePanel>
        </Frame>
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Diabaikan</span>
              <span className="text-xl font-semibold tabular-nums">{stats?.dismissed ?? "—"}</span>
            </div>
            <XCircle className="size-4 text-muted-foreground" aria-hidden="true" />
          </FramePanel>
        </Frame>
      </div>

      {/* Daftar Laporan */}
      <Frame>
        <FrameHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <FrameTitle>Antrean Laporan Peserta</FrameTitle>
              <FrameDescription>
                Laporan berstatus Menunggu ditampilkan paling atas.
              </FrameDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Cari catatan / alasan..."
                  className="h-8 w-52 pl-8 text-sm"
                  value={query}
                  onChange={(e) => {
                    setPage(1);
                    setQuery(e.target.value);
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {(["all", "open", "resolved", "dismissed"] as const).map((st) => (
                  <Button
                    key={st}
                    type="button"
                    size="xs"
                    variant={statusFilter === st ? "default" : "outline"}
                    onClick={() => {
                      setPage(1);
                      setStatusFilter(st);
                    }}
                  >
                    {st === "all"
                      ? "Semua"
                      : st === "open"
                      ? "Menunggu"
                      : st === "resolved"
                      ? "Selesai"
                      : "Diabaikan"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          {loading ? (
            <div className="p-4">
              <RegionSkeleton rows={4} />
            </div>
          ) : error ? (
            <div className="p-4">
              <RegionError message={error} onRetry={loadReports} />
            </div>
          ) : !data || data.reports.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm text-muted-foreground">
                Belum ada laporan soal rusak yang cocok dengan filter saat ini.
              </p>
              {statusFilter !== "all" || query ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStatusFilter("all");
                    setQuery("");
                    setPage(1);
                  }}
                >
                  Reset Filter
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="divide-y divide-border">
                {data.reports.map((r) => {
                  const isBusy = busyId === r.id;
                  return (
                    <div key={r.id} className="flex flex-col gap-3 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              r.status === "open"
                                ? "warning-light"
                                : r.status === "resolved"
                                ? "success-light"
                                : "secondary"
                            }
                          >
                            {r.status === "open"
                              ? "Menunggu"
                              : r.status === "resolved"
                              ? "Selesai"
                              : "Diabaikan"}
                          </Badge>
                          <Badge variant="outline">
                            {REASON_LABELS[r.reason] || r.reason}
                          </Badge>
                          <Badge variant="info-light">
                            {r.question.subtest} • Soal #{r.question_id}
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {r.reporter?.name || "Peserta"} ({r.reporter?.email || "—"}) •{" "}
                          {formatDateID(r.created_at)}
                        </span>
                      </div>

                      {r.notes ? (
                        <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground">
                          <span className="font-medium">Catatan Pelapor:</span> {r.notes}
                        </div>
                      ) : null}

                      <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background p-3 text-sm">
                        {r.question.question_text ? (
                          <RichText
                            content={r.question.question_text}
                            className="line-clamp-4"
                          />
                        ) : null}
                        {r.question.question_images && r.question.question_images.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {r.question.question_images.map((imgUrl, idx) => (
                              <img
                                key={`${r.id}-qimg-${idx}`}
                                src={imgUrl}
                                alt={`Gambar soal #${r.question_id} (${idx + 1})`}
                                loading="lazy"
                                className="max-h-40 rounded-md border border-border bg-muted/20 object-contain"
                              />
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="xs"
                          variant="default"
                          onClick={() => openEditor(r)}
                        >
                          <Edit3 className="size-3.5" aria-hidden="true" />
                          Periksa &amp; Edit Soal
                        </Button>
                        {r.status !== "resolved" ? (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(r.id, "resolved")}
                          >
                            Tandai Selesai
                          </Button>
                        ) : null}
                        {r.status !== "dismissed" ? (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(r.id, "dismissed")}
                          >
                            Abaikan
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(r.id, "open")}
                          >
                            Buka Kembali
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Menampilkan {data.reports.length} dari {data.total} laporan (Hal. {page} / {totalPages})
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Sebelumnya
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Berikutnya
                  </Button>
                </div>
              </div>
            </>
          )}
        </FramePanel>
      </Frame>

      {/* Dialog Edit Soal */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Edit Soal #{editing?.question_id} ({editSubtest})
            </DialogTitle>
            <DialogDescription>
              Perbaiki teks soal, opsi A–E, bobot nilai, atau pembahasan. Menyimpan akan otomatis menandai laporan terbuka pada soal ini sebagai Selesai.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveQuestion} className="flex flex-col gap-4">
            {editing?.question.question_images && editing.question.question_images.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <Label>Gambar Soal</Label>
                <div className="flex flex-wrap gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
                  {editing.question.question_images.map((imgUrl, idx) => (
                    <img
                      key={`edit-qimg-${idx}`}
                      src={imgUrl}
                      alt={`Gambar soal #${editing.question_id} (${idx + 1})`}
                      className="max-h-44 rounded-md border border-border bg-background object-contain"
                    />
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-question-text">Teks Soal (HTML aman didukung)</Label>
              <Textarea
                id="edit-question-text"
                rows={4}
                value={editQuestionText}
                onChange={(e) => setEditQuestionText(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Opsi Jawaban &amp; Bobot Skor</Label>
              {editOptions.map((opt, idx) => (
                <div key={opt.key} className="grid grid-cols-[44px_1fr_76px] items-center gap-2">
                  <span className="text-center text-sm font-semibold">{opt.key}</span>
                  <Input
                    type="text"
                    value={opt.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditOptions((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, text: val } : p))
                      );
                    }}
                  />
                  <Input
                    type="number"
                    min={0}
                    max={5}
                    aria-label={`Bobot opsi ${opt.key}`}
                    value={opt.score_weight}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEditOptions((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, score_weight: val } : p))
                      );
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-explanation-text">Pembahasan</Label>
              <Textarea
                id="edit-explanation-text"
                rows={4}
                value={editExplanationText}
                onChange={(e) => setEditExplanationText(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Menyimpan..." : "Simpan Perbaikan & Selesaikan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

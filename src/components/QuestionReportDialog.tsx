import { useState } from "react";
import { toast } from "sonner";
import { AlertCircle } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const REPORT_REASONS = [
  { value: "gambar_rusak", label: "Gambar atau tabel tidak muncul / rusak" },
  { value: "teks_typo", label: "Teks soal atau opsi salah ketik / terpotong" },
  { value: "kunci_keliru", label: "Kunci jawaban atau pembahasan keliru" },
  { value: "bug_tampilan", label: "Bug tampilan / tombol tidak berfungsi" },
  { value: "lainnya", label: "Masalah lainnya" },
];

export function QuestionReportDialog({
  open,
  onOpenChange,
  questionId,
  seqNo,
  attemptUUID,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questionId: number;
  seqNo: number;
  attemptUUID?: string;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0].value);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await apiRequest(`/questions/${encodeURIComponent(String(questionId))}/report`, {
        method: "POST",
        body: {
          attempt_uuid: attemptUUID || "",
          reason,
          notes: notes.trim(),
        },
      });
      toast.success("Terima kasih! Laporan soal berhasil dikirim ke tim admin.");
      setNotes("");
      setReason(REPORT_REASONS[0].value);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim laporan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-1">
            <Badge variant="destructive-light">Soal No. {seqNo}</Badge>
          </div>
          <DialogTitle>Laporkan Soal Rusak / Bug</DialogTitle>
          <DialogDescription>
            Timer ujian tetap berjalan normal. Laporan Anda membantu kami memperbaiki bank soal.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label>Jenis Masalah</Label>
            <div className="flex flex-col gap-2">
              {REPORT_REASONS.map((item) => (
                <label
                  key={item.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/50 motion-reduce:transition-none"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={item.value}
                    checked={reason === item.value}
                    onChange={() => setReason(item.value)}
                    className="accent-primary"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-notes">Detail Tambahan (Opsional)</Label>
            <Textarea
              id="report-notes"
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Jelaskan bagian yang rusak, gambar hilang, atau bug yang terjadi..."
            />
          </div>

          {error ? (
            <Alert variant="destructive" role="status" aria-live="polite">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Mengirim..." : "Kirim Laporan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

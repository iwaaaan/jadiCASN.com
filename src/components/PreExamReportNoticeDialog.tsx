import { AlertTriangle, ArrowRight } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/reui/badge";

interface PreExamReportNoticeDialogProps {
  open: boolean;
  onAcknowledge: () => void;
  title?: string;
}

export function PreExamReportNoticeDialog({
  open,
  onAcknowledge,
  title = "Sebelum Mulai Mengerjakan",
}: PreExamReportNoticeDialogProps) {
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-center gap-2">
            <Badge variant="warning-light">
              <AlertTriangle className="mr-1 size-3.5" aria-hidden="true" />
              Himbauan Kualitas Soal
            </Badge>
          </div>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            Apabila selama mengerjakan Anda menemukan soal dengan gambar tidak muncul, tabel atau rumus
            berantakan, teks terpotong, maupun opsi jawaban keliru, mohon bantu kami dengan menekan tombol{" "}
            <strong className="text-foreground">Soal Rusak</strong> yang tersedia di bagian bawah setiap soal.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex items-center gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 font-medium text-foreground">
            <AlertTriangle className="size-3.5 text-amber-500" aria-hidden="true" />
            Soal Rusak
          </span>
          <span>Laporan Anda langsung masuk ke panel admin untuk diperbaiki dari sumber asli.</span>
        </div>

        <AlertDialogFooter>
          <AlertDialogAction onClick={onAcknowledge}>
            Mengerti, Mulai Soal No. 1
            <ArrowRight className="size-4" aria-hidden="true" />
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

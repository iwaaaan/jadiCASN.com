import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  HelpCircle,
  MessageSquarePlus,
  Plus,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { formatDateID } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface SupportTicketItem {
  id: number;
  type: "ticket" | "feedback" | string;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

const FAQ_ITEMS = [
  {
    q: "Cara Melihat Pembahasan Tryout CAT",
    a: "Buka menu Riwayat atau Tryout CAT, lalu klik tombol Pembahasan pada sesi yang sudah selesai dikumpulkan.",
  },
  {
    q: "Cara Latihan Fokus Topik (Drilling Soal)",
    a: "Masuk ke menu Drilling Soal, pilih subtes (TWK/TIU/TKP) dan topik spesifik, tentukan jumlah soal serta durasi waktu, lalu klik Mulai Drilling Sekarang.",
  },
  {
    q: "Bagaimana Jika Menemukan Soal Rusak atau Gambar Tidak Muncul?",
    a: "Klik tombol Soal Rusak di bagian bawah setiap soal saat mengerjakan ujian atau pada halaman pembahasan. Laporan langsung masuk ke panel admin untuk diperbaiki.",
  },
  {
    q: "Cara Memantau Progres & Topik Terlemah",
    a: "Buka menu Analisis untuk melihat tren skor, distribusi jawaban benar/salah, serta rekomendasi topik yang perlu dilatih ulang.",
  },
  {
    q: "Cara Mengubah Nama, Target Instansi, atau Foto Profil",
    a: "Klik avatar profil Anda di pojok kanan atas, pilih Profil & Password, lalu perbarui data dan simpan perubahan.",
  },
];

const TICKET_CATEGORIES = ["Akun", "Kendala Teknis", "Materi & Soal", "Lainnya"];

export function SupportPage({ mode }: { mode: "bantuan" | "kritik-saran" }) {
  const isTicketMode = mode === "bantuan";
  const apiType = isTicketMode ? "ticket" : "feedback";

  const [items, setItems] = useState<SupportTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Form states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [category, setCategory] = useState("Akun");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ items: SupportTicketItem[] }>(`/support?type=${apiType}`);
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [apiType]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error("Judul/subjek dan isi pesan wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<SupportTicketItem>("/support", {
        method: "POST",
        body: JSON.stringify({
          type: apiType,
          category: isTicketMode ? category : "Kritik & Saran",
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      setItems((prev) => [created, ...prev]);
      setSubject("");
      setMessage("");
      setDialogOpen(false);
      toast.success(
        isTicketMode ? "Tiket bantuan berhasil dikirim." : "Terima kasih! Kritik & saran Anda sudah tersimpan."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim pesan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Badge variant="primary-light">
            {isTicketMode ? (
              <HelpCircle className="mr-1 size-3.5" aria-hidden="true" />
            ) : (
              <MessageSquarePlus className="mr-1 size-3.5" aria-hidden="true" />
            )}
            {isTicketMode ? "Pusat Bantuan" : "Masukan Pengguna"}
          </Badge>
        </div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
          {isTicketMode ? "Bantuan" : "Kritik & Saran"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isTicketMode
            ? "Temukan jawaban cepat di daftar FAQ atau buat tiket bantuan jika Anda mengalami kendala."
            : "Sampaikan masukan, ide fitur, atau catatan perbaikan untuk pengembangan jadiCASN.com."}
        </p>
      </div>

      {isTicketMode ? (
        <Frame>
          <FrameHeader>
            <FrameTitle>Pertanyaan yang Sering Diajukan</FrameTitle>
            <FrameDescription>Panduan singkat penggunaan fitur utama di jadiCASN.com.</FrameDescription>
          </FrameHeader>
          <FramePanel className="divide-y divide-border p-0">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.q} className="px-4 py-3">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium text-foreground"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen ? (
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
                  ) : null}
                </div>
              );
            })}
          </FramePanel>
        </Frame>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Kirim Kritik &amp; Saran</CardTitle>
            <CardDescription>Setiap masukan membantu kami meningkatkan kualitas soal dan aplikasi.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="feedback-subject">Subjek</Label>
                <Input
                  id="feedback-subject"
                  maxLength={200}
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ringkasan masukan Anda"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="feedback-message">Isi</Label>
                <Textarea
                  id="feedback-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tuliskan kritik, saran, atau ide perbaikan..."
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={submitting}>
                  <Send className="size-4" aria-hidden="true" />
                  {submitting ? "Mengirim..." : "Kirim Kritik & Saran"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Frame>
        <FrameHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <FrameTitle>{isTicketMode ? "Tiket Bantuan" : "Riwayat Kritik & Saran"}</FrameTitle>
            <FrameDescription>
              {isTicketMode
                ? "Daftar tiket bantuan yang pernah Anda kirimkan."
                : "Masukan yang sudah Anda kirimkan sebelumnya."}
            </FrameDescription>
          </div>
          {isTicketMode ? (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger render={<Button type="button" size="sm" />}>
                <Plus className="size-4" aria-hidden="true" />
                Tambah Tiket
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Tiket Bantuan</DialogTitle>
                  <DialogDescription>
                    Jelaskan kendala yang Anda alami agar tim kami dapat menindaklanjuti.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ticket-category">Kategori</Label>
                    <select
                      id="ticket-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {TICKET_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ticket-subject">Judul</Label>
                    <Input
                      id="ticket-subject"
                      maxLength={200}
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Judul singkat kendala"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ticket-message">Keterangan</Label>
                    <Textarea
                      id="ticket-message"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Jelaskan detail kendala Anda..."
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                      Batal
                    </Button>
                    <Button type="submit" disabled={submitting}>
                      {submitting ? "Mengirim..." : "Kirim Tiket"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : null}
        </FrameHeader>
        <FramePanel className="p-0">
          {loading ? (
            <div className="p-4">
              <RegionSkeleton rows={2} />
            </div>
          ) : error ? (
            <div className="p-4">
              <RegionError message={error} onRetry={load} />
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <RegionEmpty
                title={isTicketMode ? "Belum Ada Tiket Bantuan" : "Belum Ada Kritik & Saran"}
                description={
                  isTicketMode
                    ? "Klik Tambah Tiket jika Anda membutuhkan bantuan terkait akun atau kendala teknis."
                    : "Masukan yang Anda kirim melalui formulir di atas akan tercatat di sini."
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {items.map((item) => (
                <div key={item.id} className="flex flex-col gap-1.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" size="sm">
                        {item.category}
                      </Badge>
                      <Badge variant={item.status === "resolved" ? "success-light" : "warning-light"} size="sm">
                        {item.status === "resolved" ? "Selesai" : "Diterima"}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDateID(item.created_at)}</span>
                  </div>
                  <p className="text-sm font-medium text-foreground">{item.subject}</p>
                  <p className="text-sm text-muted-foreground">{item.message}</p>
                </div>
              ))}
            </div>
          )}
        </FramePanel>
      </Frame>
    </div>
  );
}

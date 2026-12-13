import { Crown, Users } from "lucide-react";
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

export function StaticInfoPage({ kind }: { kind: "komunitas" | "akses-akun" }) {
  if (kind === "akses-akun") {
    return (
      <div className="mx-auto max-w-2xl">
        <Card>
          <CardHeader>
            <div className="mb-1 flex items-center gap-2">
              <Badge variant="success-light">
                <Crown className="size-3" aria-hidden="true" />
                AKTIF
              </Badge>
            </div>
            <CardTitle>Status Akses Peserta</CardTitle>
            <CardDescription>
              Seluruh modul latihan, simulasi CAT, pembahasan, dan peringkat nasional aktif untuk
              akun Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li>• Kuis Harian SKD tanpa batas kuota &amp; re-test harian</li>
              <li>• Simulasi Tryout CAT 110 soal + timer server + autosave</li>
              <li>• Pembahasan lengkap &amp; gambar/tabel soal seluruh nomor</li>
              <li>• Peringkat Nasional resmi dengan tie-breaker BKN</li>
              <li>• Modul Materi HOTS TWK, TIU, TKP</li>
            </ul>
          </CardContent>
          <CardFooter className="border-t border-border pt-4">
            <Button nativeButton={false} size="sm" render={<a href="#/cat" />}>
              Mulai Tryout CAT Sekarang
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <div className="mb-1 flex items-center gap-2">
            <Badge variant="primary-light">
              <Users className="size-3" aria-hidden="true" />
              KOMUNITAS
            </Badge>
          </div>
          <CardTitle>Komunitas Pejuang CASN</CardTitle>
          <CardDescription>
            Ruang diskusi soal HOTS, strategi SKD, dan informasi resmi BKN bersama sesama peserta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Gunakan fitur Peringkat Nasional untuk memantau skor Anda dibanding peserta lain, serta
            fitur Lapor Soal Rusak di dalam ujian atau pembahasan jika menemukan soal atau kunci
            yang perlu diperbaiki oleh tim.
          </p>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button nativeButton={false} size="sm" render={<a href="#/peringkat" />}>
            Lihat Peringkat Nasional
          </Button>
          <Button nativeButton={false} variant="outline" size="sm" render={<a href="#/dashboard" />}>
            Kembali ke Dashboard
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

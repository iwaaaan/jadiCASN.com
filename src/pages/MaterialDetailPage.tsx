import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import type { MaterialDetail } from "@/types/api";
import { Badge } from "@/components/reui/badge";
import { RegionError, RegionSkeleton } from "@/components/RegionState";
import { SimpleMarkdown } from "@/components/RichText";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function MaterialDetailPage({ slug }: { slug: string }) {
  const [material, setMaterial] = useState<MaterialDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toggling, setToggling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<MaterialDetail>(
        `/materials/${encodeURIComponent(slug)}`
      );
      setMaterial(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat topik materi.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleToggleComplete() {
    if (!material) return;
    setToggling(true);
    try {
      const res = await apiRequest<{ is_completed: boolean }>(
        `/materials/${encodeURIComponent(slug)}/toggle-complete`,
        { method: "POST" }
      );
      setMaterial((prev) => (prev ? { ...prev, is_completed: res.is_completed } : prev));
      toast.success(
        res.is_completed ? "Topik ditandai selesai!" : "Status selesai dibatalkan."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status.");
    } finally {
      setToggling(false);
    }
  }

  if (loading) return <RegionSkeleton rows={3} />;
  if (error || !material) {
    return <RegionError message={error || "Topik tidak ditemukan."} onRetry={load} />;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href="#/materi" />}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Daftar Materi
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary-light">
                {material.subtest} • {material.read_minutes} mnt
              </Badge>
              <Button
                type="button"
                variant={material.is_completed ? "outline" : "default"}
                size="sm"
                disabled={toggling}
                onClick={() => void handleToggleComplete()}
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {material.is_completed ? "Selesai (Batalkan)" : "Tandai Selesai"}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-0.5">
            <CardDescription>{material.module_title}</CardDescription>
            <CardTitle>{material.topic_title}</CardTitle>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          <SimpleMarkdown content={material.content_markdown} />
        </CardContent>

        <CardFooter className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          {material.prev_topic ? (
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              className="w-full max-w-full justify-start sm:w-auto sm:max-w-[48%]"
              render={<a href={`#/materi/${encodeURIComponent(material.prev_topic.slug)}`} />}
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{material.prev_topic.topic_title}</span>
            </Button>
          ) : (
            <span className="hidden sm:inline" />
          )}

          {material.next_topic ? (
            <Button
              nativeButton={false}
              size="sm"
              className="w-full max-w-full justify-between sm:w-auto sm:max-w-[48%]"
              render={<a href={`#/materi/${encodeURIComponent(material.next_topic.slug)}`} />}
            >
              <span className="truncate">{material.next_topic.topic_title}</span>
              <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
          ) : (
            <Button nativeButton={false} size="sm" className="w-full sm:w-auto" render={<a href="#/materi" />}>
              Kembali ke Modul
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, ClipboardList, Play, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import type { AssessmentItem } from "@/types/api";
import { Badge } from "@/components/reui/badge";
import { RegionEmpty, RegionError, RegionSkeleton } from "@/components/RegionState";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function CatCatalogPage({
  onStartSlug,
}: {
  onStartSlug: (slug: string) => Promise<void>;
}) {
  const [list, setList] = useState<AssessmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [startingSlug, setStartingSlug] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<AssessmentItem[]>("/tryouts");
      setList(res || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat katalog Tryout CAT.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const { vrItems, paItems } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = !q
      ? list
      : list.filter(
          (item) =>
            item.title.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q)
        );

    const extractNum = (item: AssessmentItem): number => {
      const m = `${item.title} ${item.slug}`.match(/(\d+)\s*$/);
      return m ? Number(m[1]) : 0;
    };

    const sortDescZA = (a: AssessmentItem, b: AssessmentItem) => {
      const numDiff = extractNum(b) - extractNum(a);
      if (numDiff !== 0) return numDiff;
      return b.title.localeCompare(a.title, "id");
    };

    const isVr = (item: AssessmentItem) =>
      item.slug.toLowerCase().includes("viracun") ||
      /\bvr\b/i.test(item.title);

    const vr = matched.filter(isVr).sort(sortDescZA);
    const pa = matched.filter((item) => !isVr(item)).sort(sortDescZA);
    return { vrItems: vr, paItems: pa };
  }, [list, query]);

  async function handleStart(slug: string) {
    setStartingSlug(slug);
    try {
      await onStartSlug(slug);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memulai tryout.");
    } finally {
      setStartingSlug(null);
    }
  }

  if (loading) return <RegionSkeleton rows={4} />;
  if (error) return <RegionError message={error} onRetry={load} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-heading text-xl font-semibold tracking-tight">
            Katalog Tryout CAT SKD ({list.length} Paket)
          </h1>
          <p className="text-sm text-muted-foreground">
            Timer otoritatif server, autosave tahan gangguan koneksi, &amp; penilaian resmi BKN
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari paket tryout..."
            className="pl-8"
            aria-label="Cari paket tryout"
          />
        </div>
      </div>

      {vrItems.length === 0 && paItems.length === 0 ? (
        <RegionEmpty
          icon={<ClipboardList className="size-5" aria-hidden="true" />}
          title={query ? "Paket tidak ditemukan" : "Belum ada paket Tryout CAT"}
          description={
            query
              ? `Tidak ada paket yang cocok dengan kata kunci "${query}".`
              : "Belum ada paket Tryout CAT tersedia saat ini."
          }
          actionLabel={query ? "Reset Pencarian" : undefined}
          onAction={query ? () => setQuery("") : undefined}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {[
            { key: "vr", heading: "Seri VR", subtitle: "Urutan terbaru (Z–A)", items: vrItems },
            { key: "pa", heading: "Seri PA", subtitle: "Urutan terbaru (Z–A)", items: paItems },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <section key={group.key} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-base font-semibold tracking-tight text-foreground">
                      {group.heading}
                    </h2>
                    <Badge variant="secondary" className="tabular-nums">
                      {group.items.length} Paket
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">{group.subtitle}</span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {group.items.map((t) => {
                    const isStarting = startingSlug === t.slug;
                    return (
                      <Card key={t.slug} size="sm" className="flex flex-col justify-between">
                        <CardHeader>
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <Badge variant="primary-light">
                              {t.question_count} Soal • {Math.round(t.duration_seconds / 60)} Menit
                            </Badge>
                            <Badge variant="outline">Pembahasan Lengkap</Badge>
                          </div>
                          <CardTitle>{t.title}</CardTitle>
                          <CardDescription className="tabular-nums">
                            Passing Grade BKN: TWK {t.pg_twk} • TIU {t.pg_tiu} • TKP {t.pg_tkp}
                          </CardDescription>
                        </CardHeader>

                        <CardContent>
                          {t.official_score !== undefined && t.official_score !== null ? (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-muted-foreground">Skor Resmi #1:</span>
                              <strong className="text-sm font-semibold tabular-nums text-foreground">
                                {t.official_score} / {t.question_count * 5}
                              </strong>
                              <Badge variant={t.official_passed_pg ? "success-light" : "destructive-light"}>
                                {t.official_passed_pg ? "Lulus PG" : "Belum Lulus"}
                              </Badge>
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground">Belum pernah dikerjakan</p>
                          )}
                        </CardContent>

                        <CardFooter className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                          {t.active_attempt_uuid ? (
                            <Button
                              nativeButton={false}
                              size="sm"
                              render={<a href={`#/ujian/${t.active_attempt_uuid}`} />}
                            >
                              <Play className="size-3.5" aria-hidden="true" />
                              Lanjutkan Ujian
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isStarting}
                              onClick={() => void handleStart(t.slug)}
                            >
                              {t.attempt_count > 0 ? (
                                <RotateCcw className="size-3.5" aria-hidden="true" />
                              ) : (
                                <Play className="size-3.5" aria-hidden="true" />
                              )}
                              {isStarting
                                ? "Menyiapkan..."
                                : t.attempt_count > 0
                                  ? "Ulangi (Re-Test)"
                                  : "Mulai Tryout CAT"}
                            </Button>
                          )}

                          {t.last_completed_uuid ? (
                            <Button
                              nativeButton={false}
                              variant="outline"
                              size="sm"
                              render={<a href={`#/pembahasan/${t.last_completed_uuid}`} />}
                            >
                              Pembahasan
                            </Button>
                          ) : null}

                          <Button
                            nativeButton={false}
                            variant="outline"
                            size="sm"
                            render={<a href={`#/peringkat/${encodeURIComponent(t.slug)}`} />}
                          >
                            <Award className="size-3.5" aria-hidden="true" />
                            Peringkat
                          </Button>
                        </CardFooter>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

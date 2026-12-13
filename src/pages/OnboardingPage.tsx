import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, getToken, setAuthSession } from "@/lib/api";
import type { FormationListResponse, User } from "@/types/api";
import { Alert, AlertDescription } from "@/components/reui/alert";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const EDUCATION_LEVELS = ["SMA/SMK", "D-III", "D-IV/S-1", "S-2", "S-3"] as const;

interface WilayahProvince {
  code: string;
  name: string;
  regencies: string[];
}

export function OnboardingPage({
  user,
  onCompleted,
  onLogout,
}: {
  user: User;
  onCompleted: (updated: User) => void;
  onLogout: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(
    user.onboarding_step === "target_formation" ? 2 : 1
  );

  // Step 1: Data Diri & Almamater Pendidikan Terakhir
  const [name, setName] = useState(user.name || "");
  const [phoneWA, setPhoneWA] = useState(user.phone_wa || "");
  const [domicileProvince, setDomicileProvince] = useState(user.domicile_province || "");
  const [domicileCity, setDomicileCity] = useState(user.domicile_city || "");
  const [educationLevel, setEducationLevel] = useState(user.education_level || "");
  const [almaMater, setAlmaMater] = useState(user.alma_mater || "");
  const [studyProgram, setStudyProgram] = useState(user.study_program || "");
  const [graduationYear, setGraduationYear] = useState(
    user.graduation_year ? String(user.graduation_year) : ""
  );

  // Step 2: Formasi Target
  const [targetInstansi, setTargetInstansi] = useState(user.target_instansi || "");
  const [targetJabatan, setTargetJabatan] = useState(user.target_jabatan || "");
  const [formationQuery, setFormationQuery] = useState("");
  const [formationResults, setFormationResults] = useState<FormationListResponse["formations"]>([]);
  const [searchingFormations, setSearchingFormations] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [wilayah, setWilayah] = useState<WilayahProvince[]>([]);
  const [universities, setUniversities] = useState<string[]>([]);
  const [studyPrograms, setStudyPrograms] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/data/wilayah.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: WilayahProvince[]) => {
        if (active && Array.isArray(data)) setWilayah(data);
      })
      .catch(() => {});
    fetch("/data/universities.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: string[]) => {
        if (active && Array.isArray(data)) setUniversities(data);
      })
      .catch(() => {});
    fetch("/data/study_programs.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: string[]) => {
        if (active && Array.isArray(data)) setStudyPrograms(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (step !== 2) return;
    const q = formationQuery.trim() || studyProgram.trim();
    if (q.length < 2) {
      setFormationResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchingFormations(true);
      apiRequest<FormationListResponse>(
        `/formasi?q=${encodeURIComponent(q)}&per_page=8`
      )
        .then((res) => {
          if (active) setFormationResults(res.formations || []);
        })
        .catch(() => {
          if (active) setFormationResults([]);
        })
        .finally(() => {
          if (active) setSearchingFormations(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [step, formationQuery, studyProgram]);

  const selectedProvince = wilayah.find((p) => p.name === domicileProvince);
  const availableRegencies = selectedProvince?.regencies ?? [];

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const yearNum = Number(graduationYear);
    if (!domicileProvince.trim() || !domicileCity.trim()) {
      setError("Provinsi dan kota/kabupaten domisili wajib dipilih.");
      return;
    }
    if (!educationLevel) {
      setError("Jenjang pendidikan terakhir wajib dipilih.");
      return;
    }
    if (!Number.isInteger(yearNum) || yearNum < 1970 || yearNum > new Date().getFullYear() + 1) {
      setError("Tahun lulus tidak valid.");
      return;
    }

    setSaving(true);
    try {
      const updated = await apiRequest<User>("/me", {
        method: "PATCH",
        body: {
          name: name.trim(),
          phone_wa: phoneWA.trim(),
          domicile_province: domicileProvince.trim(),
          domicile_city: domicileCity.trim(),
          education_level: educationLevel,
          alma_mater: almaMater.trim(),
          study_program: studyProgram.trim(),
          graduation_year: yearNum,
        },
      });
      setAuthSession(getToken(), updated);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data diri.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await apiRequest<User>("/me", {
        method: "PATCH",
        body: {
          target_instansi: targetInstansi.trim(),
          target_jabatan: targetJabatan.trim(),
          complete_onboarding: true,
        },
      });
      setAuthSession(getToken(), updated);
      toast.success("Profil dan formasi target berhasil disimpan.");
      onCompleted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan formasi target.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-8">
      <div className="flex w-full max-w-lg flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="info-light">Langkah {step} dari 2</Badge>
            <span className="text-xs text-muted-foreground">{user.email}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={onLogout} type="button">
            <LogOut className="size-4" />
            Keluar
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {step === 1
                ? "Data Diri & Pendidikan Terakhir"
                : "Formasi Target CPNS"}
            </CardTitle>
            <CardDescription>
              {step === 1
                ? "Lengkapi data diri serta almamater pendidikan terakhir Anda sebelum memilih target formasi."
                : "Tentukan instansi dan jabatan CPNS yang ingin Anda tuju. Anda dapat mengubahnya kapan saja di halaman profil."}
            </CardDescription>
          </CardHeader>

          {step === 1 ? (
            <form onSubmit={(e) => void handleStep1Submit(e)}>
              <CardContent className="flex flex-col gap-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="size-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-search-formasi">Cari Formasi CASN 2026 (Opsional)</Label>
                  <Input
                    id="ob-search-formasi"
                    value={formationQuery}
                    onChange={(e) => setFormationQuery(e.target.value)}
                    placeholder="Ketik jabatan, instansi, atau jurusan untuk pilih cepat"
                  />
                  {searchingFormations && (
                    <span className="text-xs text-muted-foreground">Mencari formasi...</span>
                  )}
                  {!searchingFormations && formationResults.length > 0 && (
                    <div className="flex max-h-44 flex-col gap-1 overflow-y-auto rounded-md border p-1.5">
                      {formationResults.map((f) => (
                        <button
                          key={f.external_id}
                          type="button"
                          onClick={() => {
                            setTargetInstansi(f.instansi);
                            setTargetJabatan(f.nama_jabatan);
                          }}
                          className="flex flex-col gap-0.5 rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted"
                        >
                          <span className="font-medium text-foreground">{f.nama_jabatan}</span>
                          <span className="text-muted-foreground">
                            {f.instansi} · {f.lokasi_formasi} ({f.jumlah} kuota)
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-name">Nama Lengkap</Label>
                  <Input
                    id="ob-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama sesuai ijazah/KTP"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-wa">Nomor WhatsApp</Label>
                  <Input
                    id="ob-wa"
                    type="tel"
                    value={phoneWA}
                    onChange={(e) => setPhoneWA(e.target.value)}
                    placeholder="081234567890"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ob-prov">Provinsi Domisili</Label>
                    {wilayah.length > 0 ? (
                      <Select
                        value={domicileProvince}
                        onValueChange={(v) => {
                          const next = v ?? "";
                          setDomicileProvince(next);
                          const prov = wilayah.find((p) => p.name === next);
                          if (!prov?.regencies.includes(domicileCity)) {
                            setDomicileCity("");
                          }
                        }}
                      >
                        <SelectTrigger id="ob-prov">
                          <SelectValue placeholder="Pilih provinsi" />
                        </SelectTrigger>
                        <SelectContent>
                          {wilayah.map((p) => (
                            <SelectItem key={p.code} value={p.name}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        id="ob-prov"
                        value={domicileProvince}
                        onChange={(e) => setDomicileProvince(e.target.value)}
                        placeholder="Contoh: Jawa Barat"
                        required
                      />
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ob-city">Kota / Kabupaten Domisili</Label>
                    {wilayah.length > 0 ? (
                      <Select
                        value={domicileCity}
                        onValueChange={(v) => setDomicileCity(v ?? "")}
                        disabled={!domicileProvince}
                      >
                        <SelectTrigger id="ob-city">
                          <SelectValue
                            placeholder={
                              domicileProvince ? "Pilih kota/kabupaten" : "Pilih provinsi dulu"
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {availableRegencies.map((city) => (
                            <SelectItem key={city} value={city}>
                              {city}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        id="ob-city"
                        value={domicileCity}
                        onChange={(e) => setDomicileCity(e.target.value)}
                        placeholder="Contoh: Kota Bandung"
                        required
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ob-edu">Jenjang Pendidikan Terakhir</Label>
                    <Select
                      value={educationLevel}
                      onValueChange={(v) => setEducationLevel(v ?? "")}
                    >
                      <SelectTrigger id="ob-edu">
                        <SelectValue placeholder="Pilih jenjang" />
                      </SelectTrigger>
                      <SelectContent>
                        {EDUCATION_LEVELS.map((lvl) => (
                          <SelectItem key={lvl} value={lvl}>
                            {lvl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ob-year">Tahun Lulus</Label>
                    <Input
                      id="ob-year"
                      type="number"
                      min={1970}
                      max={new Date().getFullYear() + 1}
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(e.target.value)}
                      placeholder="Contoh: 2024"
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-alma">Almamater (Nama Kampus / Sekolah)</Label>
                  <Input
                    id="ob-alma"
                    list={
                      educationLevel !== "SMA/SMK" && universities.length > 0
                        ? "ob-alma-list"
                        : undefined
                    }
                    value={almaMater}
                    onChange={(e) => setAlmaMater(e.target.value)}
                    placeholder="Contoh: Universitas Indonesia"
                    required
                  />
                  {educationLevel !== "SMA/SMK" && universities.length > 0 && (
                    <datalist id="ob-alma-list">
                      {universities.map((u) => (
                        <option key={u} value={u} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-prodi">Program Studi / Jurusan</Label>
                  <Input
                    id="ob-prodi"
                    list={studyPrograms.length > 0 ? "ob-prodi-list" : undefined}
                    value={studyProgram}
                    onChange={(e) => setStudyProgram(e.target.value)}
                    placeholder="Contoh: Ilmu Hukum"
                    required
                  />
                  {studyPrograms.length > 0 && (
                    <datalist id="ob-prodi-list">
                      {studyPrograms.map((sp) => (
                        <option key={sp} value={sp} />
                      ))}
                    </datalist>
                  )}
                </div>
              </CardContent>

              <CardFooter className="justify-end pt-6">
                <Button type="submit" disabled={saving}>
                  {saving ? "Menyimpan..." : "Lanjut ke Formasi Target"}
                  <ArrowRight className="size-4" />
                </Button>
              </CardFooter>
            </form>
          ) : (
            <form onSubmit={(e) => void handleStep2Submit(e)}>
              <CardContent className="flex flex-col gap-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="size-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-search-formasi">Cari Formasi CASN 2026 (Opsional)</Label>
                  <Input
                    id="ob-search-formasi"
                    value={formationQuery}
                    onChange={(e) => setFormationQuery(e.target.value)}
                    placeholder="Ketik jabatan, instansi, atau jurusan untuk pilih cepat"
                  />
                  {searchingFormations && (
                    <span className="text-xs text-muted-foreground">Mencari formasi...</span>
                  )}
                  {!searchingFormations && formationResults.length > 0 && (
                    <div className="flex max-h-44 flex-col gap-1 overflow-y-auto rounded-md border p-1.5">
                      {formationResults.map((f) => (
                        <button
                          key={f.external_id}
                          type="button"
                          onClick={() => {
                            setTargetInstansi(f.instansi);
                            setTargetJabatan(f.nama_jabatan);
                          }}
                          className="flex flex-col gap-0.5 rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted"
                        >
                          <span className="font-medium text-foreground">{f.nama_jabatan}</span>
                          <span className="text-muted-foreground">
                            {f.instansi} · {f.lokasi_formasi} ({f.jumlah} kuota)
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-instansi">Instansi Target</Label>
                  <Input
                    id="ob-instansi"
                    value={targetInstansi}
                    onChange={(e) => setTargetInstansi(e.target.value)}
                    placeholder="Contoh: Kementerian Keuangan"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ob-jabatan">Jabatan / Formasi Target</Label>
                  <Input
                    id="ob-jabatan"
                    value={targetJabatan}
                    onChange={(e) => setTargetJabatan(e.target.value)}
                    placeholder="Contoh: Analis Hukum Ahli Pertama"
                    required
                  />
                </div>
              </CardContent>

              <CardFooter className="justify-between pt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setError("");
                    setStep(1);
                  }}
                  disabled={saving}
                >
                  <ArrowLeft className="size-4" />
                  Kembali
                </Button>
                <Button type="submit" disabled={saving}>
                  <CheckCircle2 className="size-4" />
                  {saving ? "Menyimpan..." : "Simpan & Masuk Dashboard"}
                </Button>
              </CardFooter>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

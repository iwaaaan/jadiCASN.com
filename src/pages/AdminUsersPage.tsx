import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Lock,
  MailPlus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import type {
  AdminUsersResponse,
  AllowedEmailItem,
  RegistrationSettingsResponse,
  User,
} from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { RegionError, RegionSkeleton } from "@/components/RegionState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function AdminUsersPage({ currentUser }: { currentUser: User }) {
  const [usersData, setUsersData] = useState<AdminUsersResponse | null>(null);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  const [regMode, setRegMode] = useState<"open" | "allowlist">("open");
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmailItem[]>([]);
  const [regLoading, setRegLoading] = useState(true);
  const [regError, setRegError] = useState("");
  const [savingMode, setSavingMode] = useState(false);

  const [rawEmails, setRawEmails] = useState("");
  const [emailNote, setEmailNote] = useState("");
  const [addingEmails, setAddingEmails] = useState(false);
  const [deletingEmailId, setDeletingEmailId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "20",
        status: statusFilter,
      });
      if (query.trim()) {
        params.set("q", query.trim());
      }
      const res = await apiRequest<AdminUsersResponse>(`/admin/users?${params.toString()}`);
      setUsersData(res);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : "Gagal memuat daftar pengguna.");
    } finally {
      setUsersLoading(false);
    }
  }, [page, query, statusFilter]);

  const loadRegistrationSettings = useCallback(async () => {
    setRegLoading(true);
    setRegError("");
    try {
      const res = await apiRequest<RegistrationSettingsResponse>("/admin/registration-settings");
      setRegMode(res.registration_mode || "open");
      setAllowedEmails(res.allowed_emails || []);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "Gagal memuat pengaturan pendaftaran.");
    } finally {
      setRegLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    void loadRegistrationSettings();
  }, [loadRegistrationSettings]);

  async function handleToggleActive(target: User) {
    const nextActive = !(target.is_active ?? true);
    setBusyUserId(target.id);
    try {
      const updated = await apiRequest<User>(`/admin/users/${target.id}/status`, {
        method: "PATCH",
        body: { is_active: nextActive },
      });
      setUsersData((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === target.id ? { ...u, ...updated } : u)),
            }
          : prev
      );
      toast.success(
        nextActive
          ? `Akun ${target.name} berhasil diaktifkan.`
          : `Akun ${target.name} dinonaktifkan dan sesinya diputus.`
      );
      void loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status akun.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleRole(target: User) {
    const nextRole = target.role === "admin" ? "user" : "admin";
    setBusyUserId(target.id);
    try {
      const updated = await apiRequest<User>(`/admin/users/${target.id}/role`, {
        method: "PATCH",
        body: { role: nextRole },
      });
      setUsersData((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === target.id ? { ...u, ...updated } : u)),
            }
          : prev
      );
      toast.success(`Role ${target.name} diubah menjadi ${nextRole}.`);
      void loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah role pengguna.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleChangeRegistrationMode(mode: "open" | "allowlist") {
    if (mode === regMode) return;
    setSavingMode(true);
    try {
      await apiRequest("/admin/registration-settings", {
        method: "PATCH",
        body: { registration_mode: mode },
      });
      setRegMode(mode);
      toast.success(
        mode === "open"
          ? "Pendaftaran dibuka untuk semua email."
          : "Pendaftaran dibatasi hanya untuk email yang terdaftar di daftar izin."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan mode pendaftaran.");
    } finally {
      setSavingMode(false);
    }
  }

  async function handleAddAllowedEmails(e: React.FormEvent) {
    e.preventDefault();
    if (!rawEmails.trim()) {
      toast.error("Masukkan minimal satu alamat email.");
      return;
    }
    setAddingEmails(true);
    try {
      const res = await apiRequest<{ added: number; allowed_emails: AllowedEmailItem[] }>(
        "/admin/allowed-emails",
        {
          method: "POST",
          body: { raw: rawEmails, note: emailNote.trim() },
        }
      );
      setAllowedEmails(res.allowed_emails || []);
      setRawEmails("");
      setEmailNote("");
      toast.success(
        res.added > 0
          ? `${res.added} email berhasil ditambahkan ke daftar izin.`
          : "Email tersebut sudah ada di daftar izin."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menambahkan email.");
    } finally {
      setAddingEmails(false);
    }
  }

  async function handleDeleteAllowedEmail(id: number) {
    setDeletingEmailId(id);
    try {
      await apiRequest(`/admin/allowed-emails/${id}`, { method: "DELETE" });
      setAllowedEmails((prev) => prev.filter((item) => item.id !== id));
      toast.success("Email dihapus dari daftar izin.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus email.");
    } finally {
      setDeletingEmailId(null);
    }
  }

  const stats = usersData?.stats;
  const totalPages = usersData ? Math.max(1, Math.ceil(usersData.total / usersData.per_page)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Kelola Pengguna &amp; Akses Pendaftaran
          </h1>
          <p className="text-sm text-muted-foreground">
            Aktifkan atau nonaktifkan akun peserta, atur role admin, dan kendalikan email yang diizinkan mendaftar.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void loadUsers();
            void loadRegistrationSettings();
          }}
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Muat Ulang
        </Button>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Total Pengguna</span>
              <span className="text-xl font-semibold tabular-nums">{stats?.total_users ?? "—"}</span>
            </div>
            <Users className="size-4 text-muted-foreground" aria-hidden="true" />
          </FramePanel>
        </Frame>
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Akun Aktif</span>
              <span className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats?.active_users ?? "—"}
              </span>
            </div>
            <UserCheck className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </FramePanel>
        </Frame>
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Dinonaktifkan</span>
              <span className="text-xl font-semibold tabular-nums text-red-600 dark:text-red-400">
                {stats?.inactive_users ?? "—"}
              </span>
            </div>
            <UserX className="size-4 text-red-600 dark:text-red-400" aria-hidden="true" />
          </FramePanel>
        </Frame>
        <Frame>
          <FramePanel className="flex items-center justify-between gap-2 p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Administrator</span>
              <span className="text-xl font-semibold tabular-nums">{stats?.admin_users ?? "—"}</span>
            </div>
            <Shield className="size-4 text-primary" aria-hidden="true" />
          </FramePanel>
        </Frame>
      </div>

      {/* Bagian 1: Kebijakan Pendaftaran & Daftar Email Diizinkan */}
      <Frame>
        <FrameHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <FrameTitle>Kontrol Pendaftaran &amp; Email Diizinkan</FrameTitle>
              <FrameDescription>
                Saat mode Terbuka aktif, siapa pun dapat mendaftar. Aktifkan mode Daftar Izin untuk membatasi pendaftaran baru hanya ke email tertentu.
              </FrameDescription>
            </div>
            <Badge variant={regMode === "open" ? "success-light" : "warning-light"}>
              {regMode === "open" ? "Pendaftaran Terbuka" : "Hanya Email Terdaftar"}
            </Badge>
          </div>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-5 p-4 sm:p-5">
          {regLoading ? (
            <RegionSkeleton rows={3} />
          ) : regError ? (
            <RegionError message={regError} onRetry={loadRegistrationSettings} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={regMode === "open" ? "default" : "outline"}
                  disabled={savingMode}
                  onClick={() => void handleChangeRegistrationMode("open")}
                >
                  <Unlock className="size-3.5" aria-hidden="true" />
                  Terbuka untuk Semua
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={regMode === "allowlist" ? "default" : "outline"}
                  disabled={savingMode}
                  onClick={() => void handleChangeRegistrationMode("allowlist")}
                >
                  <Lock className="size-3.5" aria-hidden="true" />
                  Batasi ke Email Tertentu
                </Button>
              </div>

              {regMode === "allowlist" && allowedEmails.length === 0 ? (
                <Alert variant="warning">
                  <AlertCircle aria-hidden="true" />
                  <AlertTitle>Daftar izin email masih kosong</AlertTitle>
                  <AlertDescription>
                    Tambahkan minimal satu email di bawah agar peserta baru dapat mendaftar saat mode terbatas aktif.
                  </AlertDescription>
                </Alert>
              ) : null}

              <form onSubmit={handleAddAllowedEmails} className="grid gap-3 md:grid-cols-[1fr_220px_auto] md:items-end">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="allowed-emails-input">Tambah Email Diizinkan</Label>
                  <Textarea
                    id="allowed-emails-input"
                    rows={2}
                    placeholder="Contoh: budi@gmail.com, ani@gmail.com (bisa banyak sekaligus, pisah koma atau baris baru)"
                    value={rawEmails}
                    onChange={(e) => setRawEmails(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="allowed-email-note">Catatan (Opsional)</Label>
                  <Input
                    id="allowed-email-note"
                    type="text"
                    placeholder="Mis. Batch 1 / Peserta VIP"
                    value={emailNote}
                    onChange={(e) => setEmailNote(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={addingEmails}>
                  <MailPlus className="size-4" aria-hidden="true" />
                  {addingEmails ? "Menyimpan..." : "Tambah Email"}
                </Button>
              </form>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Daftar Email Diizinkan ({allowedEmails.length})
                </span>
                {allowedEmails.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    Belum ada email khusus yang ditambahkan ke daftar izin.
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-lg border border-border">
                    {allowedEmails.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-medium text-foreground truncate">{item.email}</span>
                          {item.note ? (
                            <span className="text-xs text-muted-foreground">{item.note}</span>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Hapus ${item.email}`}
                          disabled={deletingEmailId === item.id}
                          onClick={() => void handleDeleteAllowedEmail(item.id)}
                        >
                          <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </FramePanel>
      </Frame>

      {/* Bagian 2: Daftar Pengguna */}
      <Frame>
        <FrameHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <FrameTitle>Daftar Akun Pengguna</FrameTitle>
              <FrameDescription>
                Menonaktifkan akun akan langsung memutus sesi login perangkat yang sedang aktif.
              </FrameDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Cari nama atau email..."
                  className="h-8 w-52 pl-8 text-sm"
                  value={query}
                  onChange={(e) => {
                    setPage(1);
                    setQuery(e.target.value);
                  }}
                />
              </div>
              <div className="flex items-center gap-1">
                {(["all", "active", "inactive"] as const).map((st) => (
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
                    {st === "all" ? "Semua" : st === "active" ? "Aktif" : "Nonaktif"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          {usersLoading ? (
            <div className="p-4">
              <RegionSkeleton rows={5} />
            </div>
          ) : usersError ? (
            <div className="p-4">
              <RegionError message={usersError} onRetry={loadUsers} />
            </div>
          ) : !usersData || usersData.users.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm text-muted-foreground">
                Tidak ada pengguna yang cocok dengan filter saat ini.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                  setPage(1);
                }}
              >
                Reset Filter
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Pengguna</th>
                      <th className="px-4 py-2.5 font-medium">Target Instansi</th>
                      <th className="px-4 py-2.5 font-medium">Role</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usersData.users.map((u) => {
                      const isSelf = u.id === currentUser.id;
                      const isActive = u.is_active ?? true;
                      const isBusy = busyUserId === u.id;
                      return (
                        <tr key={u.id} className="hover:bg-muted/30 transition-colors motion-reduce:transition-none">
                          <td className="px-4 py-3">
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {u.name} {isSelf ? "(Anda)" : ""}
                              </span>
                              <span className="text-xs text-muted-foreground">{u.email}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {u.target_instansi || "—"}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={u.role === "admin" ? "info-light" : "secondary"}>
                              {u.role === "admin" ? "Admin" : "Peserta"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={isActive ? "success-light" : "destructive-light"}>
                              {isActive ? "Aktif" : "Nonaktif"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={isSelf || isBusy}
                                onClick={() => void handleToggleRole(u)}
                              >
                                {u.role === "admin" ? "Jadikan Peserta" : "Jadikan Admin"}
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant={isActive ? "destructive" : "default"}
                                disabled={isSelf || isBusy}
                                onClick={() => void handleToggleActive(u)}
                              >
                                {isActive ? "Nonaktifkan" : "Aktifkan"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Menampilkan {usersData.users.length} dari {usersData.total} pengguna (Hal. {page} / {totalPages})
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
    </div>
  );
}

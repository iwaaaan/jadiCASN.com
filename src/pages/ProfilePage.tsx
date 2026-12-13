import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, getToken, setAuthSession } from "@/lib/api";
import { getInitials } from "@/lib/format";
import type { User } from "@/types/api";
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

export function ProfilePage({
  onUserUpdated,
}: {
  onUserUpdated: (user: User) => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [targetInstansi, setTargetInstansi] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<User>("/me");
      setUser(res);
      setName(res.name || "");
      setTargetInstansi(res.target_instansi || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat profil.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAvatarSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowed.has(file.type)) {
      toast.error("Format foto harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Ukuran foto maksimal 2 MB.");
      return;
    }

    const form = new FormData();
    form.append("avatar", file);
    setUploadingAvatar(true);
    try {
      const updated = await apiRequest<User>("/me/avatar", {
        method: "POST",
        body: form,
      });
      setAuthSession(getToken(), updated);
      setUser(updated);
      onUserUpdated(updated);
      toast.success("Foto profil berhasil diperbarui.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto profil.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleDeleteAvatar() {
    setUploadingAvatar(true);
    try {
      const updated = await apiRequest<User>("/me/avatar", {
        method: "DELETE",
      });
      setAuthSession(getToken(), updated);
      setUser(updated);
      onUserUpdated(updated);
      toast.success("Foto profil dihapus.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus foto profil.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await apiRequest<User>("/me", {
        method: "PATCH",
        body: {
          name: name.trim(),
          target_instansi: targetInstansi.trim(),
        },
      });
      setAuthSession(getToken(), updated);
      setUser(updated);
      onUserUpdated(updated);
      toast.success("Profil berhasil diperbarui.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan profil.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiRequest("/me", {
        method: "PATCH",
        body: {
          current_password: currentPassword,
          new_password: newPassword,
        },
      });
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password berhasil diperbarui.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengganti password.");
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading) return <RegionSkeleton rows={3} />;
  if (error || !user) {
    return <RegionError message={error || "Profil tidak tersedia."} onRetry={load} />;
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Frame>
        <FrameHeader className="flex flex-row flex-wrap items-center justify-between gap-3 text-left">
          <div className="flex min-w-0 flex-col gap-0.5 text-left">
            <FrameTitle>Profil Akun</FrameTitle>
            <FrameDescription className="break-all">{user.email}</FrameDescription>
          </div>
          <Badge variant="success-light" className="shrink-0">
            Akses Penuh Aktif
          </Badge>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-5">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name}
                  className="size-14 shrink-0 rounded-full border border-border object-cover sm:size-16"
                />
              ) : (
                <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground sm:size-16">
                  {getInitials(user.name)}
                </div>
              )}

              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">Foto Profil</span>
                <span className="text-xs text-muted-foreground">
                  Format JPG, PNG, atau WebP • Maksimal 2 MB
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                aria-label="Pilih file foto profil"
                onChange={(e) => void handleAvatarSelected(e)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="size-3.5" aria-hidden="true" />
                {uploadingAvatar
                  ? "Mengunggah..."
                  : user.avatar_url
                    ? "Ganti Foto"
                    : "Unggah Foto"}
              </Button>
              {user.avatar_url ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingAvatar}
                  onClick={() => void handleDeleteAvatar()}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Hapus
                </Button>
              ) : null}
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="prof-name">Nama Lengkap</Label>
              <Input
                id="prof-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="prof-instansi">Target Instansi</Label>
              <Input
                id="prof-instansi"
                placeholder="Contoh: Kemenkeu / Pemprov DKI"
                value={targetInstansi}
                onChange={(e) => setTargetInstansi(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={savingProfile}>
                {savingProfile ? "Menyimpan..." : "Simpan Profil"}
              </Button>
            </div>
          </form>
        </FramePanel>
      </Frame>

      <Frame>
        <FrameHeader>
          <FrameTitle>Keamanan &amp; Password</FrameTitle>
          <FrameDescription>Ubah password akun Anda secara berkala</FrameDescription>
        </FrameHeader>
        <FramePanel>
          <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="prof-cur-pw">Password Saat Ini</Label>
              <Input
                id="prof-cur-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="prof-new-pw">Password Baru</Label>
              <Input
                id="prof-new-pw"
                type="password"
                required
                minLength={8}
                placeholder="Minimal 8 karakter"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="outline" size="sm" disabled={savingPassword}>
                {savingPassword ? "Memperbarui..." : "Ganti Password"}
              </Button>
            </div>
          </form>
        </FramePanel>
      </Frame>
    </div>
  );
}

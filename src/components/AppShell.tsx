import React, { useEffect, useState } from "react";
import {
  Award,
  BookOpen,
  ClipboardList,
  Crown,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
} from "lucide-react";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { User } from "@/types/api";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const DESKTOP_NAV = [
  { route: "dashboard", hash: "#/dashboard", label: "Dashboard" },
  { route: "materi", hash: "#/materi", label: "Materi SKD" },
  { route: "harian", hash: "#/harian", label: "Kuis Harian" },
  { route: "drilling", hash: "#/drilling", label: "Drilling Soal" },
  { route: "cat", hash: "#/cat", label: "Tryout CAT" },
  { route: "analisis", hash: "#/analisis", label: "Analisis" },
  { route: "riwayat", hash: "#/riwayat", label: "Riwayat" },
  { route: "peringkat", hash: "#/peringkat", label: "Peringkat" },
];

const MOBILE_BOTTOM_TABS = [
  { route: "dashboard", hash: "#/dashboard", label: "Beranda", icon: LayoutDashboard },
  { route: "materi", hash: "#/materi", label: "Materi", icon: BookOpen },
  { route: "harian", hash: "#/harian", label: "Harian", icon: Sparkles },
  { route: "cat", hash: "#/cat", label: "Tryout", icon: ClipboardList },
  { route: "riwayat", hash: "#/riwayat", label: "Riwayat", icon: History },
];

export function AppShell({
  route,
  user,
  hideChrome,
  onNavigate,
  onLogout,
  children,
}: {
  route: string;
  user: User | null;
  hideChrome?: boolean;
  onNavigate: (hash: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [headerVisible, setHeaderVisible] = useState(true);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      if (currentY <= 16) {
        setHeaderVisible(true);
      } else if (currentY < lastY - 4) {
        setHeaderVisible(true);
      } else if (currentY > lastY + 8 && currentY > 56) {
        setHeaderVisible(false);
      }
      lastY = currentY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (hideChrome) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header
        className={cn(
          "sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          headerVisible ? "translate-y-0" : "-translate-y-full"
        )}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <a
              href={user ? "#/dashboard" : "#/"}
              className="flex items-center gap-2 font-semibold tracking-tight text-foreground"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                JC
              </span>
              <span className="text-sm sm:text-base">
                jadi<span className="text-red-600 dark:text-red-400">CASN</span>
              </span>
            </a>

            {user ? (
              <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-1">
                {DESKTOP_NAV.map((item) => {
                  const isActive = route === item.route;
                  return (
                    <a
                      key={item.route}
                      href={item.hash}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "rounded-lg px-2.5 py-1.5 text-sm transition-colors motion-reduce:transition-none",
                        isActive
                          ? "bg-primary/10 font-medium text-primary"
                          : "font-normal text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      )}
                    >
                      {item.label}
                    </a>
                  );
                })}
              </nav>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {!user ? (
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                render={<a href="#/login" />}
              >
                Masuk
              </Button>
            ) : (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label="Menu profil pengguna"
                      />
                    }
                  >
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.name}
                        className="size-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                        {getInitials(user.name)}
                      </span>
                    )}
                    <span className="hidden sm:inline max-w-32 truncate">{user.name}</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <div className="px-2 py-1.5">
                      <p className="text-sm font-medium truncate">{user.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                      <div className="mt-1.5">
                        <Badge variant="success-light">Akses Penuh Aktif</Badge>
                      </div>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onNavigate("#/drilling")}>
                      <Sparkles className="size-4" aria-hidden="true" />
                      Drilling Soal
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/analisis")}>
                      <Award className="size-4" aria-hidden="true" />
                      Analisis Belajar
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/peringkat")}>
                      <Award className="size-4" aria-hidden="true" />
                      Peringkat Nasional
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/komunitas")}>
                      <Users className="size-4" aria-hidden="true" />
                      Komunitas Pejuang
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/akses-akun")}>
                      <Crown className="size-4" aria-hidden="true" />
                      Status Akses
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/profil")}>
                      <UserIcon className="size-4" aria-hidden="true" />
                      Profil &amp; Password
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/bantuan")}>
                      <HelpCircle className="size-4" aria-hidden="true" />
                      Bantuan &amp; FAQ
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onNavigate("#/kritik-saran")}>
                      <MessageSquarePlus className="size-4" aria-hidden="true" />
                      Kritik &amp; Saran
                    </DropdownMenuItem>
                    {user.role === "admin" ? (
                      <>
                        <DropdownMenuItem onClick={() => onNavigate("#/admin/users")}>
                          <ShieldCheck className="size-4" aria-hidden="true" />
                          Kelola Pengguna
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onNavigate("#/admin/reports")}>
                          <ShieldAlert className="size-4" aria-hidden="true" />
                          Laporan Soal Rusak
                        </DropdownMenuItem>
                      </>
                    ) : null}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={onLogout}
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                      Keluar
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>
      </header>

      <main className={cn("mx-auto max-w-7xl px-4 py-6 sm:px-6", user ? "pb-24 md:pb-8" : "")}>
        {children}
      </main>

      {user ? (
        <nav
          aria-label="Navigasi bawah mobile"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          <div className="grid grid-cols-5 px-1 py-1">
            {MOBILE_BOTTOM_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = route === tab.route;
              return (
                <a
                  key={tab.route}
                  href={tab.hash}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-xs transition-colors motion-reduce:transition-none",
                    isActive
                      ? "bg-primary/10 font-medium text-primary"
                      : "font-normal text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </a>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

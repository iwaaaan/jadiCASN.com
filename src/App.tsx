import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { apiRequest, clearAuthSession, getStoredUser, getToken, setAuthSession } from "@/lib/api";
import { useHashRoute } from "@/hooks/useHashRoute";
import type { AttemptSession, User } from "@/types/api";
import { AppShell } from "@/components/AppShell";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { RegionSkeleton } from "@/components/RegionState";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";

const AdminReportsPage = lazy(() =>
  import("@/pages/AdminReportsPage").then((m) => ({ default: m.AdminReportsPage }))
);
const AdminUsersPage = lazy(() =>
  import("@/pages/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage }))
);
const AnalyticsPage = lazy(() =>
  import("@/pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage }))
);
const CatCatalogPage = lazy(() =>
  import("@/pages/CatCatalogPage").then((m) => ({ default: m.CatCatalogPage }))
);
const DailyQuizPage = lazy(() =>
  import("@/pages/DailyQuizPage").then((m) => ({ default: m.DailyQuizPage }))
);
const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const DrillingPage = lazy(() =>
  import("@/pages/DrillingPage").then((m) => ({ default: m.DrillingPage }))
);
const ExamRunnerPage = lazy(() =>
  import("@/pages/ExamRunnerPage").then((m) => ({ default: m.ExamRunnerPage }))
);
const HistoryPage = lazy(() =>
  import("@/pages/HistoryPage").then((m) => ({ default: m.HistoryPage }))
);
const LeaderboardPage = lazy(() =>
  import("@/pages/LeaderboardPage").then((m) => ({ default: m.LeaderboardPage }))
);
const MaterialDetailPage = lazy(() =>
  import("@/pages/MaterialDetailPage").then((m) => ({
    default: m.MaterialDetailPage,
  }))
);
const MaterialsPage = lazy(() =>
  import("@/pages/MaterialsPage").then((m) => ({ default: m.MaterialsPage }))
);
const OnboardingPage = lazy(() =>
  import("@/pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage }))
);
const ProfilePage = lazy(() =>
  import("@/pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);
const RegisterPage = lazy(() =>
  import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage }))
);
const ReviewPage = lazy(() =>
  import("@/pages/ReviewPage").then((m) => ({ default: m.ReviewPage }))
);
const StaticInfoPage = lazy(() =>
  import("@/pages/StaticInfoPage").then((m) => ({ default: m.StaticInfoPage }))
);
const SupportPage = lazy(() =>
  import("@/pages/SupportPage").then((m) => ({ default: m.SupportPage }))
);

export function App() {
  const { route, param, query, navigate } = useHashRoute();
  const [user, setUser] = useState<User | null>(() =>
    getToken() ? getStoredUser() : null
  );

  const isAuthed = Boolean(getToken() && user);
  const isUserIncomplete = (u: User | null | undefined) =>
    Boolean(u && u.role !== "admin" && (u.onboarding_step !== "completed" || !u.onboarding_completed_at));
  const needsOnboarding = isAuthed && isUserIncomplete(user);

  useEffect(() => {
    const googleToken = query.get("google_token");
    const googleError = query.get("google_error");
    if (!googleToken && !googleError) return;

    if (googleError) {
      const messages: Record<string, string> = {
        not_configured: "Login dengan Google belum dikonfigurasi pada server.",
        cancelled: "Login dengan Google dibatalkan.",
        state_mismatch: "Sesi otentikasi Google tidak valid. Silakan coba lagi.",
        unverified_email: "Email Google Anda belum terverifikasi.",
        account_disabled: "Akun Anda dinonaktifkan oleh administrator.",
        registration_restricted: "Pendaftaran akun baru saat ini dibatasi untuk email yang diizinkan.",
        oauth_failed: "Gagal memproses login Google. Silakan coba lagi.",
      };
      toast.error(messages[googleError] || "Gagal masuk dengan Google.");
      navigate("#/login");
      return;
    }

    if (googleToken) {
      let active = true;
      apiRequest<User>(
        "/me",
        {
          headers: { Authorization: `Bearer ${googleToken}` },
        },
        false
      )
        .then((me) => {
          if (!active) return;
          setAuthSession(googleToken, me);
          setUser(me);
          toast.success(`Selamat datang, ${me.name}!`);
          navigate(isUserIncomplete(me) ? "#/onboarding" : "#/dashboard");
        })
        .catch(() => {
          if (!active) return;
          clearAuthSession();
          toast.error("Gagal memverifikasi sesi Google Anda. Silakan coba lagi.");
          navigate("#/login");
        });
      return () => {
        active = false;
      };
    }
  }, [navigate, query]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
    };
    window.addEventListener("maucasn:session-expired", onExpired);
    return () => window.removeEventListener("maucasn:session-expired", onExpired);
  }, []);

  useEffect(() => {
    if (!isAuthed) return;
    let checking = false;
    const verifyActiveSession = async () => {
      if (checking || !getToken()) return;
      checking = true;
      try {
        const me = await apiRequest<User>("/me");
        const token = getToken();
        if (token && me) {
          setAuthSession(token, me);
          setUser(me);
        }
      } catch {
        // apiRequest handles 401 SESSION_REVOKED -> clearAuthSession + redirect
      } finally {
        checking = false;
      }
    };
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void verifyActiveSession();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    void verifyActiveSession();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void verifyActiveSession();
      }
    }, 30_000);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [isAuthed]);

  useEffect(() => {
    if (query.has("google_token") || query.has("google_error")) return;
    if (!isAuthed && route !== "home" && route !== "login" && route !== "register") {
      navigate("#/");
    } else if (needsOnboarding && route !== "onboarding") {
      navigate("#/onboarding");
    } else if (
      isAuthed &&
      !needsOnboarding &&
      (route === "home" || route === "login" || route === "register" || route === "onboarding")
    ) {
      navigate("#/dashboard");
    }
  }, [isAuthed, needsOnboarding, navigate, query, route]);

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" }, false);
    } catch {
      // Ignore logout network failures
    }
    clearAuthSession();
    setUser(null);
    toast.success("Anda telah keluar dari akun.");
    navigate("#/login");
  }, [navigate]);

  const handleStartSlug = useCallback(
    async (slug: string) => {
      const session = await apiRequest<AttemptSession>(
        `/assessments/${encodeURIComponent(slug)}/attempts`,
        { method: "POST" }
      );
      navigate(`#/ujian/${encodeURIComponent(session.uuid)}`);
    },
    [navigate]
  );

  const hideChrome =
    route === "ujian" || route === "login" || route === "register" || route === "onboarding";

  let content: React.ReactNode = null;
  if (!isAuthed) {
    if (route === "register") {
      content = (
        <RegisterPage
          onSuccess={(u) => {
            setUser(u);
            navigate(isUserIncomplete(u) ? "#/onboarding" : "#/dashboard");
          }}
        />
      );
    } else if (route === "login") {
      content = (
        <LoginPage
          onSuccess={(u) => {
            setUser(u);
            navigate(isUserIncomplete(u) ? "#/onboarding" : "#/dashboard");
          }}
        />
      );
    } else {
      content = <LandingPage />;
    }
  } else {
    switch (route) {
      case "onboarding":
        content = (
          <OnboardingPage
            user={user!}
            onCompleted={(u) => {
              setUser(u);
              navigate("#/dashboard");
            }}
            onLogout={() => void handleLogout()}
          />
        );
        break;
      case "dashboard":
        content = <DashboardPage user={user!} onStartSlug={handleStartSlug} />;
        break;
      case "materi":
        content = param ? <MaterialDetailPage slug={param} /> : <MaterialsPage />;
        break;
      case "harian":
        content = <DailyQuizPage onStartSlug={handleStartSlug} />;
        break;
      case "cat":
        content = <CatCatalogPage onStartSlug={handleStartSlug} />;
        break;
      case "drilling":
        content = (
          <DrillingPage
            sessionUUID={param}
            initialSubtest={query.get("subtest") ?? undefined}
            initialCategory={query.get("category") ?? undefined}
            onNavigate={navigate}
          />
        );
        break;
      case "analisis":
        content = <AnalyticsPage onNavigate={navigate} />;
        break;
      case "ujian":
        content = param ? (
          <ExamRunnerPage attemptUUID={param} onNavigate={navigate} />
        ) : (
          <DashboardPage user={user!} onStartSlug={handleStartSlug} />
        );
        break;
      case "pembahasan":
        content = param ? (
          <ReviewPage attemptUUID={param} onStartSlug={handleStartSlug} />
        ) : (
          <HistoryPage onStartSlug={handleStartSlug} />
        );
        break;
      case "riwayat":
        content = <HistoryPage onStartSlug={handleStartSlug} />;
        break;
      case "peringkat":
        content = (
          <LeaderboardPage
            targetSlug={param}
            onSelectSlug={(slug) => navigate(`#/peringkat/${encodeURIComponent(slug)}`)}
          />
        );
        break;
      case "profil":
        content = <ProfilePage onUserUpdated={(u) => setUser(u)} />;
        break;
      case "komunitas":
        content = <StaticInfoPage kind="komunitas" />;
        break;
      case "bantuan":
        content = <SupportPage mode="bantuan" />;
        break;
      case "kritik-saran":
        content = <SupportPage mode="kritik-saran" />;
        break;
      case "akses-akun":
      case "vip-gratis":
        content = <StaticInfoPage kind="akses-akun" />;
        break;
      case "admin":
        if (user?.role === "admin" && param === "users") {
          content = <AdminUsersPage currentUser={user} />;
        } else if (user?.role === "admin" && param === "reports") {
          content = <AdminReportsPage />;
        } else {
          content = <DashboardPage user={user!} onStartSlug={handleStartSlug} />;
        }
        break;
      default:
        content = <DashboardPage user={user!} onStartSlug={handleStartSlug} />;
        break;
    }
  }

  return (
    <AppShell
      route={route}
      user={isAuthed ? user : null}
      hideChrome={hideChrome}
      onNavigate={navigate}
      onLogout={() => void handleLogout()}
    >
      <ErrorBoundary resetKey={`${route}:${param || ""}`}>
        <Suspense fallback={<RegionSkeleton rows={4} />}>{content}</Suspense>
      </ErrorBoundary>
      <PwaInstallPrompt hidden={route === "ujian"} />
    </AppShell>
  );
}

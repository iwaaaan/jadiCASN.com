import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "maucasn_pwa_prompt_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isAlreadyInstalled(): boolean {
  if (typeof window === "undefined") return true;
  const standaloneMedia = window.matchMedia?.("(display-mode: standalone)")?.matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return Boolean(standaloneMedia || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isAppleTouch =
    /iphone|ipad|ipod/.test(ua) ||
    (ua.includes("macintosh") && "ontouchend" in document);
  const isSafari = ua.includes("safari") && !ua.includes("crios") && !ua.includes("fxios");
  return isAppleTouch && isSafari;
}

function isRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaInstallPrompt({ hidden = false }: { hidden?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(() => isRecentlyDismissed() || isAlreadyInstalled());
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (dismissed || isAlreadyInstalled()) return;

    if (isIosSafari()) {
      setShowIosGuide(true);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowIosGuide(false);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosGuide(false);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [dismissed]);

  function handleDismiss() {
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage failures in private browsing
    }
    setDismissed(true);
  }

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setDismissed(true);
      } else {
        handleDismiss();
      }
    } finally {
      setInstalling(false);
    }
  }

  if (hidden || dismissed || (!deferredPrompt && !showIosGuide)) {
    return null;
  }

  return (
    <aside
      aria-label="Ajakan pasang aplikasi jadiCASN"
      className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-xl border border-border bg-background/95 p-3.5 shadow-lg backdrop-blur transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:hidden"
    >
      <div className="flex items-start gap-3">
        <img
          src="/assets/icons/icon-192.png"
          alt="Ikon jadiCASN"
          className="size-11 shrink-0 rounded-xl border border-border object-cover"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">
              {showIosGuide ? "Pasang jadiCASN di iPhone" : "Pasang Aplikasi jadiCASN"}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Tutup ajakan pasang aplikasi"
              className="-mt-1 -mr-1 text-muted-foreground"
              onClick={handleDismiss}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>

          {showIosGuide ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Ketuk ikon{" "}
              <Share className="inline size-3.5 align-text-bottom text-primary" aria-hidden="true" />{" "}
              <span className="font-medium text-foreground">Bagikan</span> di Safari, lalu pilih{" "}
              <span className="font-medium text-foreground">Tambah ke Layar Utama</span>.
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Buka latihan &amp; tryout CAT lebih cepat langsung dari layar utama ponsel Anda.
            </p>
          )}

          <div className="mt-1.5 flex items-center gap-2">
            {!showIosGuide ? (
              <Button
                type="button"
                size="xs"
                disabled={installing}
                onClick={() => void handleInstallClick()}
              >
                <Download className="size-3.5" aria-hidden="true" />
                {installing ? "Memasang..." : "Pasang Sekarang"}
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="xs" onClick={handleDismiss}>
              {showIosGuide ? "Mengerti" : "Nanti Saja"}
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}

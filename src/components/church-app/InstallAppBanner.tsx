"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallAppBannerProps {
  churchName: string;
}

export function InstallAppBanner({ churchName }: InstallAppBannerProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(true); // Start hidden until client checks
  const [isIos, setIsIos] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // @ts-expect-error Safari standalone flag
      Boolean(window.navigator.standalone);
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent || "";
    const ios = /iPad|iPhone|iPod/i.test(ua);
    const inApp = /FBAN|FBAV|Messenger|Instagram|Line\/|MicroMessenger/i.test(ua);
    setIsIos(ios);
    setIsInAppBrowser(inApp);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isInstalled || dismissed) return null;

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowManualGuide((prev) => !prev);
  }

  return (
    <div className="no-print mb-4 rounded-2xl border border-[#e5b454]/45 bg-gradient-to-r from-[#281e0d] via-[#1c160d] to-[#141821] p-3.5 shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e5b454] text-[#090b10]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-white">
              Install {churchName} on Your Phone
            </p>
            <p className="text-[11px] text-slate-300">
              {isInAppBrowser
                ? 'Tap ⋮ (top-right) → "Open in Chrome" to install directly on your phone!'
                : deferredPrompt
                  ? "1-tap install directly onto your Home Screen — opens like a native app!"
                  : isIos
                    ? 'Tap Share (↑) → "Add to Home Screen" to install on iPhone.'
                    : 'Add directly to your phone Home Screen for 1-tap access.'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isInAppBrowser && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-3.5 py-2 text-[11px] font-extrabold text-[#090b10] shadow hover:brightness-110"
            >
              {isIos && !deferredPrompt ? (
                <Share className="h-3.5 w-3.5" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Install App
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            title="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {showManualGuide && (
        <div className="mt-3 rounded-xl border border-white/10 bg-[#0b0e15] p-3 text-[11px] text-slate-300 space-y-1">
          {isIos ? (
            <>
              <p className="font-bold text-[#e5b454]">iPhone / iPad Safari Install:</p>
              <p>1. Tap the <strong>Share</strong> icon (square with arrow up ↑) at the bottom of Safari.</p>
              <p>2. Scroll down and tap <strong>Add to Home Screen</strong> → tap <strong>Add</strong>!</p>
            </>
          ) : (
            <>
              <p className="font-bold text-[#e5b454]">Android Chrome Install:</p>
              <p>1. Tap the <strong>⋮ menu</strong> (3 dots at top-right of Chrome).</p>
              <p>2. Tap <strong>Add to Home screen</strong> or <strong>Install app</strong> → tap <strong>Install</strong>!</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

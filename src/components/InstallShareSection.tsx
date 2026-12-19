"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Share2,
  Smartphone,
} from "lucide-react";
import { QrCodeCanvas } from "./QrCodeCanvas";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const LIVE_DEFAULT_URL = "https://church-one.fynx-ph.workers.dev";

export function InstallShareSection({ compact = false }: { compact?: boolean }) {
  const [appUrl, setAppUrl] = useState(LIVE_DEFAULT_URL);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setAppUrl(window.location.origin);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  }

  function handleCopy() {
    navigator.clipboard.writeText(appUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleNativeShare() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "ChurchOne — All-in-One Church Management App",
          text: "Create your church's own digital home with Members, Life Groups, Attendance QR, Events & Direct-to-Church Giving!",
          url: appUrl,
        });
        return;
      } catch {
        // fall back to copy
      }
    }
    handleCopy();
  }

  return (
    <section
      id="install"
      className={compact ? "" : "mx-auto max-w-6xl px-4 py-12 sm:px-6"}
    >
      <div className="overflow-hidden rounded-3xl border border-[#e5b454]/30 bg-gradient-to-br from-[#19150d] via-[#121620] to-[#0d1017] p-6 shadow-xl sm:p-8">
        <div className="grid items-center gap-8 md:grid-cols-2">
          {/* Left: Install App & Share Instructions */}
          <div className="space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e5b454]/35 bg-[#e5b454]/10 px-3 py-1 text-xs font-bold text-[#e5b454]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>Installable Mobile App (Android &amp; iPhone)</span>
            </div>

            <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Scan, Install &amp; Share ChurchOne
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              No Play Store or App Store download needed! Scan the QR code with any
              smartphone camera to open <strong>ChurchOne</strong> immediately and
              install it right onto your Home Screen like a native app.
            </p>

            {/* Primary Install + Share Buttons */}
            <div className="flex flex-wrap gap-2.5 pt-1">
              {installed ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-extrabold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  ChurchOne App Installed!
                </span>
              ) : deferredPrompt ? (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-5 py-2.5 text-xs font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110"
                >
                  <Download className="h-4 w-4" />
                  Install ChurchOne App Now
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-2 rounded-xl bg-[#e5b454] px-4 py-2.5 text-xs font-extrabold text-[#090b10] transition hover:brightness-110"
              >
                <Share2 className="h-4 w-4" />
                Share App Link
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0b0e15] px-4 py-2.5 text-xs font-bold text-white hover:border-[#e5b454]/50"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Link Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#e5b454]" />
                    Copy URL
                  </>
                )}
              </button>
            </div>

            {/* Step-by-Step Phone Install Guide */}
            <div className="grid gap-3 pt-2 text-xs sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#0b0e15]/80 p-3.5">
                <p className="font-extrabold text-[#e5b454]">Android (Chrome / Edge)</p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  1. Scan QR or open link in Chrome.
                  <br />
                  2. Tap <strong>⋮ Menu → Install app</strong> (or{" "}
                  <strong>Add to Home screen</strong>).
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0b0e15]/80 p-3.5">
                <p className="font-extrabold text-[#e5b454]">iPhone / iPad (Safari)</p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  1. Scan QR and open link in Safari.
                  <br />
                  2. Tap <strong>Share (↑) → Add to Home Screen</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Right: Scannable & Downloadable QR Card */}
          <div className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-[#0b0e15] p-6 text-center">
            <p className="mb-3 text-[11px] font-extrabold uppercase tracking-widest text-[#e5b454]">
              Official ChurchOne App QR Code
            </p>
            <QrCodeCanvas
              value={appUrl}
              size={200}
              darkColor="#090b10"
              label={appUrl}
              downloadFileName="churchone-app-qr"
            />
            <p className="mt-3 max-w-xs text-[11px] text-slate-400">
              Click <strong>Download QR PNG</strong> to save and print on church posters
              or share on Facebook &amp; Messenger!
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

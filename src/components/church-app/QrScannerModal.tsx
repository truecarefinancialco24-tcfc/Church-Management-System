"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Keyboard, Loader2, QrCode, X } from "lucide-react";
import { AttendanceItem } from "./types";

interface QrScannerModalProps {
  churchSlug: string;
  serviceDate: string;
  serviceType: "SUNDAY" | "YOUTH" | "KIDS" | "LIFE_GROUP";
  onCheckedIn: (record: AttendanceItem, memberName: string) => void;
  onClose: () => void;
}

export function QrScannerModal({
  churchSlug,
  serviceDate,
  serviceType,
  onCheckedIn,
  onClose,
}: QrScannerModalProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastSuccess, setLastSuccess] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  async function processQrPayload(payload: string) {
    const trimmed = payload.trim();
    if (!trimmed) return;

    // Debounce duplicate camera frame reads (3 seconds)
    const now = Date.now();
    if (
      lastScannedRef.current.code === trimmed &&
      now - lastScannedRef.current.at < 3000
    ) {
      return;
    }
    lastScannedRef.current = { code: trimmed, at: now };

    setSubmitting(true);
    setScanError(null);
    setLastSuccess(null);

    try {
      const res = await fetch(`/api/churches/${churchSlug}/attendance/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrPayload: trimmed,
          serviceDate,
          serviceType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setScanError(data.error || "Invalid QR pass.");
      } else {
        setLastSuccess(
          `${data.member.fullName} (${data.member.ageGroup}) marked PRESENT!`
        );
        setManualToken("");
        onCheckedIn(data.record, data.member.fullName);
      }
    } catch {
      setScanError("Network error while checking in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function startCamera() {
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("churchone-qr-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          processQrPayload(decodedText);
        },
        () => {
          // ignore per-frame miss
        }
      );
      setCameraActive(true);
    } catch {
      setCameraError(
        "Camera permission unavailable on this device. You can still enter or paste a Member QR token below."
      );
      setCameraActive(false);
    }
  }

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // already stopped
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  async function handleClose() {
    await stopCamera();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-[#e5b454]/40 bg-[#121620] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#e5b454]">
              {serviceType} • {serviceDate}
            </p>
            <h3 className="flex items-center gap-2 text-lg font-extrabold text-white">
              <QrCode className="h-5 w-5 text-[#e5b454]" />
              QR Attendance Scanner
            </h3>
          </div>
          <button
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#090b10]">
          <div id="churchone-qr-reader" className="w-full min-h-[210px]" />
          {!cameraActive && (
            <div className="flex flex-col items-center justify-center gap-2 px-4 pb-6 pt-2 text-center">
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-5 py-2.5 text-xs font-extrabold text-[#090b10] shadow-md"
              >
                <Camera className="h-4 w-4" />
                Start Phone / Webcam Scanner
              </button>
              <p className="text-[11px] text-slate-400">
                Point camera at any member&apos;s Digital Church QR ID pass.
              </p>
            </div>
          )}
        </div>

        {cameraError && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {cameraError}
          </p>
        )}

        {lastSuccess && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{lastSuccess}</span>
          </div>
        )}

        {scanError && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/15 p-3 text-xs font-semibold text-rose-300">
            {scanError}
          </p>
        )}

        {/* Manual Token Check-in Fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            processQrPayload(manualToken);
          }}
          className="space-y-2 border-t border-white/10 pt-3"
        >
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
            <Keyboard className="h-3.5 w-3.5 text-[#e5b454]" />
            Or Enter / Paste Member QR Token
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="e.g., NBC-A1B2C3D4"
              className="flex-1 rounded-xl border border-white/15 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-[#e5b454]"
            />
            <button
              type="submit"
              disabled={submitting || !manualToken.trim()}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-[#090b10] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Check In"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

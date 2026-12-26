"use client";

import { useEffect, useRef, useState } from "react";
import { Phone, PhoneIncoming, PhoneOff, Video, Volume2 } from "lucide-react";

export interface IncomingCallPayload {
  id: string;
  chatRoomId: string | null;
  callerId: string;
  callerName: string;
  callerAvatarUrl: string | null;
  calleeId: string | null;
  roomTitle: string;
  videoRoomCode: string;
  callType: "VIDEO" | "AUDIO" | string;
  status: string;
  createdAt: string;
}

export interface ActiveOutgoingCall {
  id: string;
  calleeName: string;
  roomTitle: string;
  videoRoomCode: string;
  callType: "VIDEO" | "AUDIO";
  status: string;
}

interface IncomingCallOverlayProps {
  churchSlug: string;
  enabled: boolean;
  outgoingCall: ActiveOutgoingCall | null;
  onOutgoingCallChange: (next: ActiveOutgoingCall | null) => void;
  onAcceptCall: (room: {
    roomCode: string;
    title: string;
    audioOnly: boolean;
  }) => void;
}

/** Shared global AudioContext unlocked on the very first tap anywhere in the app */
let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockRingtoneAudio(): boolean {
  const ctx = getOrCreateAudioCtx();
  if (!ctx) return false;
  try {
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    // Play a silent 1-sample buffer to satisfy iOS Safari / Android Chrome gesture unlock
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return ctx.state === "running";
  } catch {
    return false;
  }
}

/** Bright, loud Messenger-style phone ringtone melody audible clearly on mobile speakers */
export function playLoudIncomingRingtone(): boolean {
  const ctx = getOrCreateAudioCtx();
  if (!ctx) return false;
  try {
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (ctx.state !== "running") return false;

    const now = ctx.currentTime;
    // Crisp 4-note ascending phone chime (A5 -> C#6 -> E6 -> A6) with triangle + sine richness
    const melody = [
      { freq: 880, offset: 0.0, dur: 0.16 },
      { freq: 1108.73, offset: 0.16, dur: 0.16 },
      { freq: 1318.51, offset: 0.32, dur: 0.16 },
      { freq: 1760, offset: 0.48, dur: 0.32 },
    ];

    for (const note of melody) {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.offset);

      harm.type = "sine";
      harm.frequency.setValueAtTime(note.freq * 0.5, now + note.offset);

      gain.gain.setValueAtTime(0.001, now + note.offset);
      gain.gain.linearRampToValueAtTime(0.55, now + note.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + note.offset + note.dur
      );

      osc.connect(gain);
      harm.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.offset);
      harm.start(now + note.offset);
      osc.stop(now + note.offset + note.dur + 0.02);
      harm.stop(now + note.offset + note.dur + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

/** Subtle outgoing "ringing..." phone ringback tone heard by the caller */
function playOutgoingRingback() {
  const ctx = getOrCreateAudioCtx();
  if (!ctx || ctx.state !== "running") return;
  try {
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(440, now);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(480, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.05);
    gain.gain.setValueAtTime(0.18, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.98);
    osc2.stop(now + 0.98);
  } catch {
    // ignore
  }
}

export function IncomingCallOverlay({
  churchSlug,
  enabled,
  outgoingCall,
  onOutgoingCallChange,
  onAcceptCall,
}: IncomingCallOverlayProps) {
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(
    null
  );
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [answering, setAnswering] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const unlockedOnceRef = useRef(false);

  // Unlock AudioContext on the VERY FIRST tap/touch anywhere in the app so incoming calls ALWAYS ring out loud!
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const handleGesture = () => {
      const ok = unlockRingtoneAudio();
      if (ok) {
        unlockedOnceRef.current = true;
        setSoundBlocked(false);
      }
    };
    window.addEventListener("pointerdown", handleGesture, { passive: true });
    window.addEventListener("touchstart", handleGesture, { passive: true });
    window.addEventListener("click", handleGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleGesture);
      window.removeEventListener("touchstart", handleGesture);
      window.removeEventListener("click", handleGesture);
    };
  }, [enabled]);

  // Poll /api/churches/[slug]/calls every 2.5s for incoming rings & outgoing call answers
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    async function poll() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/churches/${churchSlug}/calls`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();

        const inc: IncomingCallPayload | null = data.incomingCall || null;
        if (inc && !dismissedIds.has(inc.id)) {
          setIncomingCall(inc);
        } else {
          setIncomingCall(null);
        }

        if (outgoingCall && data.outgoingCall?.id === outgoingCall.id) {
          const srvStatus = data.outgoingCall.status;
          if (srvStatus === "ACCEPTED") {
            setStatusToast(`${outgoingCall.calleeName} answered the call!`);
            setTimeout(() => setStatusToast(null), 3500);
            onOutgoingCallChange(null);
          } else if (srvStatus === "DECLINED") {
            setStatusToast(`${outgoingCall.calleeName} declined the call.`);
            setTimeout(() => setStatusToast(null), 4000);
            onOutgoingCallChange(null);
          } else if (srvStatus === "ENDED" || srvStatus === "MISSED") {
            onOutgoingCallChange(null);
          }
        }
      } catch {
        // Ignore transient network hiccups
      }
    }

    poll();
    const timer = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [churchSlug, enabled, dismissedIds, outgoingCall, onOutgoingCallChange]);

  // Play loud repeating ringtone + vibration on RECEIVER'S phone when an incoming call arrives!
  useEffect(() => {
    if (!incomingCall) {
      setSoundBlocked(false);
      return;
    }

    const ringOnce = () => {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate([500, 200, 500, 200, 500]);
        } catch {
          // ignore
        }
      }
      const played = playLoudIncomingRingtone();
      setSoundBlocked(!played);
    };

    ringOnce();
    const ringTimer = setInterval(ringOnce, 1800);
    return () => {
      clearInterval(ringTimer);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(0);
        } catch {
          // ignore
        }
      }
    };
  }, [incomingCall]);

  // Play outgoing ringback tone on CALLER'S phone while waiting for the other person to answer!
  useEffect(() => {
    if (!outgoingCall) return;
    unlockRingtoneAudio();
    playOutgoingRingback();
    const timer = setInterval(playOutgoingRingback, 2600);
    return () => clearInterval(timer);
  }, [outgoingCall]);

  async function handleRespond(status: "ACCEPTED" | "DECLINED") {
    if (!incomingCall) return;
    setAnswering(true);
    const callSnap = incomingCall;
    setDismissedIds((prev) => new Set(prev).add(callSnap.id));
    setIncomingCall(null);

    try {
      await fetch(`/api/churches/${churchSlug}/calls`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId: callSnap.id, status }),
      });
    } catch {
      // still proceed to room on accept
    } finally {
      setAnswering(false);
    }

    if (status === "ACCEPTED") {
      onAcceptCall({
        roomCode: callSnap.videoRoomCode,
        title: callSnap.roomTitle,
        audioOnly: callSnap.callType === "AUDIO",
      });
    }
  }

  async function handleCancelOutgoing() {
    if (!outgoingCall) return;
    const id = outgoingCall.id;
    onOutgoingCallChange(null);
    await fetch(`/api/churches/${churchSlug}/calls`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callId: id, status: "ENDED" }),
    }).catch(() => {});
  }

  return (
    <>
      {/* Status Toast (Answered / Declined) */}
      {statusToast && (
        <div className="fixed left-1/2 top-20 z-[80] -translate-x-1/2 rounded-full border border-[#e5b454]/50 bg-[#141821]/95 px-4 py-2 text-xs font-extrabold text-[#e5b454] shadow-2xl backdrop-blur-md">
          {statusToast}
        </div>
      )}

      {/* Outgoing Call Ringing Banner (shown to caller while waiting for receiver to answer) */}
      {outgoingCall && (
        <div className="fixed inset-x-4 top-20 z-[75] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-emerald-400/50 bg-[#0f1c19]/95 px-4 py-3 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
              {outgoingCall.callType === "AUDIO" ? (
                <Phone className="h-5 w-5 animate-bounce" />
              ) : (
                <Video className="h-5 w-5 animate-pulse" />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-white">
                Calling {outgoingCall.calleeName}...
              </p>
              <p className="text-[10px] text-emerald-300">
                Ringing their phone now • Waiting to answer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelOutgoing}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-[11px] font-extrabold text-white hover:bg-rose-500"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            Cancel
          </button>
        </div>
      )}

      {/* FULL-SCREEN MESSENGER-STYLE INCOMING VIDEO / AUDIO CALL OVERLAY */}
      {incomingCall && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#06080d]/95 p-6 backdrop-blur-lg">
          <div className="w-full max-w-sm rounded-3xl border border-[#e5b454]/40 bg-gradient-to-b from-[#1a1f2e] to-[#10141e] p-7 text-center shadow-2xl space-y-5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <PhoneIncoming className="h-3.5 w-3.5 animate-bounce" />
              {incomingCall.callType === "AUDIO"
                ? "Incoming Audio Call"
                : "Incoming Video Call"}
            </div>

            <div className="flex flex-col items-center">
              <div className="relative">
                <span className="absolute -inset-3 rounded-full bg-emerald-500/25 animate-ping" />
                {incomingCall.callerAvatarUrl ? (
                  <img
                    src={incomingCall.callerAvatarUrl}
                    alt={incomingCall.callerName}
                    className="relative h-24 w-24 rounded-full border-4 border-[#e5b454] object-cover shadow-2xl"
                  />
                ) : (
                  <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#e5b454] bg-[#e5b454] text-2xl font-extrabold text-[#090b10] shadow-2xl">
                    {incomingCall.callerName.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <h3 className="mt-4 text-xl font-extrabold text-white">
                {incomingCall.callerName}
              </h3>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-300">
                <Volume2 className="h-3.5 w-3.5 text-[#e5b454] animate-pulse" />
                {incomingCall.calleeId
                  ? "Calling you personally..."
                  : `Group Call: ${incomingCall.roomTitle}`}
              </p>

              {soundBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    unlockRingtoneAudio();
                    if (playLoudIncomingRingtone()) setSoundBlocked(false);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#e5b454]/50 bg-[#e5b454]/15 px-3.5 py-1.5 text-[11px] font-extrabold text-[#e5b454]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Tap to Enable Ringtone Sound
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={answering}
                onClick={() => handleRespond("DECLINED")}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-rose-600 py-4 text-xs font-extrabold text-white shadow-lg hover:bg-rose-500 disabled:opacity-50"
              >
                <PhoneOff className="h-6 w-6" />
                Decline
              </button>

              <button
                type="button"
                disabled={answering}
                onClick={() => handleRespond("ACCEPTED")}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-4 text-xs font-extrabold text-[#090b10] shadow-lg hover:bg-emerald-400 disabled:opacity-50"
              >
                {incomingCall.callType === "AUDIO" ? (
                  <Phone className="h-6 w-6" />
                ) : (
                  <Video className="h-6 w-6" />
                )}
                Answer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

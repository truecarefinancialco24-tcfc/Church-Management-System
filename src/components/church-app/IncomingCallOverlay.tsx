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

/** Synthesizes a clean Messenger-style dual-tone phone chime with Web Audio API (no external MP3!) */
function playRingPulse(ctx: AudioContext) {
  try {
    const now = ctx.currentTime;
    const notes = [659.25, 880]; // E5 -> A5 pleasant chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.18);
      gain.gain.setValueAtTime(0.001, now + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.18 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 0.38);
    });
  } catch {
    // Ignore autoplay restrictions before first tap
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

  const audioCtxRef = useRef<AudioContext | null>(null);

  // Poll /api/churches/[slug]/calls every 3s for incoming rings & outgoing call answers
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

        // Update outgoing call state when receiver Answers or Declines
        if (outgoingCall && data.outgoingCall?.id === outgoingCall.id) {
          const srvStatus = data.outgoingCall.status;
          if (srvStatus === "ACCEPTED") {
            setStatusToast(`${outgoingCall.calleeName} joined the call!`);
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
    const timer = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [churchSlug, enabled, dismissedIds, outgoingCall, onOutgoingCallChange]);

  // Play repeating ringtone + phone vibration whenever an incoming call is ringing!
  useEffect(() => {
    if (!incomingCall) return;

    const AudioCtx =
      typeof window !== "undefined"
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        : undefined;

    const ringOnce = () => {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate([350, 200, 350]);
        } catch {
          // ignore
        }
      }
      if (AudioCtx) {
        try {
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx();
          }
          if (audioCtxRef.current.state === "suspended") {
            audioCtxRef.current.resume().catch(() => {});
          }
          playRingPulse(audioCtxRef.current);
        } catch {
          // ignore
        }
      }
    };

    ringOnce();
    const ringTimer = setInterval(ringOnce, 2200);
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
          <div className="w-full max-w-sm rounded-3xl border border-[#e5b454]/40 bg-gradient-to-b from-[#1a1f2e] to-[#10141e] p-7 text-center shadow-2xl space-y-6">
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

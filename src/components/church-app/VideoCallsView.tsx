"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Hand,
  Loader2,
  Mic,
  PhoneOff,
  Plus,
  Radio,
  Signal,
  Trash2,
  Video,
  VideoOff,
  Wifi,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import {
  playLoudIncomingRingtone,
  unlockRingtoneAudio,
} from "./IncomingCallOverlay";
import { VideoMeetingItem } from "./types";

interface VideoCallsViewProps {
  churchSlug: string;
  churchName: string;
  currentUserId: string | null;
  currentUserName: string;
  canModerate: boolean;
  meetings: VideoMeetingItem[];
  quickJoinRoom?: {
    roomCode: string;
    title: string;
    audioOnly?: boolean;
  } | null;
  onClearQuickJoin?: () => void;
  onMeetingsChange: (next: VideoMeetingItem[]) => void;
}

const MEETING_CATEGORIES = [
  { value: "LIFE_GROUP", label: "Life Group Online" },
  { value: "LEADERS_MEETING", label: "Leaders Meeting" },
  { value: "PRAYER", label: "Online Prayer Night" },
  { value: "DISCIPLESHIP", label: "Discipleship Class" },
  { value: "WORSHIP", label: "Worship / Ministry Team" },
  { value: "GENERAL", label: "General Church Meeting" },
] as const;

const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  MEETING_CATEGORIES.map((c) => [c.value, c.label])
);

function buildVideoCallUrl(params: {
  roomCode: string;
  userName: string;
  engine: "SFU" | "LOW_DATA";
  audioOnly: boolean;
}): string {
  const safeRoom = encodeURIComponent(params.roomCode);
  const safeName = encodeURIComponent(params.userName || "Church Member");

  if (params.engine === "LOW_DATA") {
    // VDO.Ninja Direct Turbo — auto-starts BOTH camera & mic immediately (zero lobby, full echo cancellation & global TURN relay for PH 4G/LTE!)
    const videoParam = params.audioOnly
      ? "&novideo&audiobitrate=64"
      : "&quality=1&bitrate=650&audiobitrate=64";
    return `https://vdo.ninja/?room=${safeRoom}&label=${safeName}${videoParam}&autostart&aec=1&agc=1&denoise=1&showlist`;
  }

  // MiroTalk Cloud SFU for larger multi-person meetings
  return `https://sfu.mirotalk.com/join/${safeRoom}?name=${safeName}&audio=1&video=${
    params.audioOnly ? "0" : "1"
  }&notify=1`;
}

export function VideoCallsView({
  churchSlug,
  churchName,
  currentUserId,
  currentUserName,
  canModerate,
  meetings,
  quickJoinRoom = null,
  onClearQuickJoin,
  onMeetingsChange,
}: VideoCallsViewProps) {
  const [activeCall, setActiveCall] = useState<{
    roomCode: string;
    title: string;
    customLink?: string | null;
  } | null>(null);
  // Default to LOW_DATA (VDO.Ninja Direct Turbo) for guaranteed 2-way mobile camera + clear voice across PH networks!
  const [engine, setEngine] = useState<"SFU" | "LOW_DATA">("LOW_DATA");
  const [audioOnly, setAudioOnly] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Native Camera & Mic pre-check state (fixes Android/iOS cross-origin iframe permission block!)
  const [mediaCheck, setMediaCheck] = useState<
    "idle" | "checking" | "granted" | "denied"
  >("idle");
  const [mediaErrorMsg, setMediaErrorMsg] = useState<string | null>(null);

  // Live synced Wave Hand / Call Reactions banner
  const [liveReaction, setLiveReaction] = useState<{
    emoji: string;
    label: string;
    byName: string;
    ts: number;
  } | null>(null);
  const [lastSeenReactionTs, setLastSeenReactionTs] = useState<number>(0);

  // Create Meeting modal
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("LIFE_GROUP");
  const [scheduledFor, setScheduledFor] = useState("");
  const [defaultEngine, setDefaultEngine] = useState<"SFU" | "LOW_DATA">("LOW_DATA");
  const [customLink, setCustomLink] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function requestDeviceMediaPermission(isAudioOnly: boolean) {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMediaCheck("granted");
      return;
    }
    setMediaCheck("checking");
    setMediaErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: !isAudioOnly,
      });
      // Immediately release hardware tracks so the video call room gets 100% exclusive access
      stream.getTracks().forEach((t) => t.stop());
      await new Promise((r) => setTimeout(r, 250));
      setMediaCheck("granted");
    } catch (err) {
      // Fallback: if camera failed, still try audio-only permission
      if (!isAudioOnly) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          audioStream.getTracks().forEach((t) => t.stop());
          await new Promise((r) => setTimeout(r, 200));
          setMediaCheck("granted");
          setMediaErrorMsg(
            "Microphone ready (camera was unavailable or denied)."
          );
          return;
        } catch {
          // fall through to denied
        }
      }
      setMediaCheck("denied");
      setMediaErrorMsg(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Camera & Microphone permission was blocked on this phone. Tap 'Retry Permission' or allow Camera & Mic in browser settings."
          : "Could not access Camera/Mic automatically. Tap 'Open Full-Screen Call' below for best mobile audio & video."
      );
    }
  }

  // Auto-join when launched directly from a Life Group card, Messenger Call, or Answered Ring!
  useEffect(() => {
    if (quickJoinRoom) {
      const isAudio = Boolean(quickJoinRoom.audioOnly);
      setActiveCall({
        roomCode: quickJoinRoom.roomCode,
        title: quickJoinRoom.title,
      });
      setEngine("LOW_DATA");
      setAudioOnly(isAudio);
      setLastSeenReactionTs(Date.now());
      requestDeviceMediaPermission(isAudio);
      onClearQuickJoin?.();
    }
  }, [quickJoinRoom, onClearQuickJoin]);

  // Poll live Wave Hand & Call Reactions while inside an active video call
  useEffect(() => {
    if (!activeCall) return;
    let cancelled = false;
    const pollReaction = async () => {
      try {
        const res = await fetch(
          `/api/churches/${churchSlug}/calls?roomCode=${encodeURIComponent(
            activeCall.roomCode
          )}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const rx = data.roomReaction;
        if (rx && typeof rx.ts === "number" && rx.ts > lastSeenReactionTs) {
          setLastSeenReactionTs(rx.ts);
          setLiveReaction(rx);
          setTimeout(() => {
            setLiveReaction((curr) => (curr?.ts === rx.ts ? null : curr));
          }, 5000);
        }
      } catch {
        // ignore transient poll errors
      }
    };
    const timer = setInterval(pollReaction, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeCall, churchSlug, lastSeenReactionTs]);

  async function handleSendCallReaction(emoji: string, label: string) {
    if (!activeCall) return;
    const ts = Date.now();
    const localRx = { emoji, label, byName: currentUserName, ts };
    setLastSeenReactionTs(ts);
    setLiveReaction(localRx);
    setTimeout(() => {
      setLiveReaction((curr) => (curr?.ts === ts ? null : curr));
    }, 5000);

    await fetch(`/api/churches/${churchSlug}/calls`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomCode: activeCall.roomCode,
        reaction: { emoji, label },
      }),
    }).catch(() => {});
  }

  async function handleCreateMeeting(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/meetings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          scheduledFor: scheduledFor.trim() || undefined,
          defaultEngine,
          customLink: customLink.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not start video meeting.");
      } else if (data.meeting) {
        const created: VideoMeetingItem = {
          id: data.meeting.id,
          title: data.meeting.title,
          category: data.meeting.category,
          roomCode: data.meeting.roomCode,
          hostName: data.meeting.hostName,
          scheduledFor: data.meeting.scheduledFor,
          defaultEngine: data.meeting.defaultEngine,
          customLink: data.meeting.customLink,
          isActive: data.meeting.isActive,
          createdById: data.meeting.createdById,
          createdAt: data.meeting.createdAt,
        };
        onMeetingsChange([created, ...meetings]);
        setTitle("");
        setScheduledFor("");
        setCustomLink("");
        setShowCreate(false);
        setEngine(created.defaultEngine === "LOW_DATA" ? "LOW_DATA" : "SFU");
        setActiveCall({
          roomCode: created.roomCode,
          title: created.title,
          customLink: created.customLink,
        });
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(meeting: VideoMeetingItem) {
    const res = await fetch(`/api/churches/${churchSlug}/meetings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        meetingId: meeting.id,
        isActive: !meeting.isActive,
      }),
    });
    if (res.ok) {
      onMeetingsChange(
        meetings.map((m) =>
          m.id === meeting.id ? { ...m, isActive: !m.isActive } : m
        )
      );
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/meetings?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onMeetingsChange(meetings.filter((m) => m.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  }

  // =========================================================================
  // ACTIVE IN-APP HIGH-SIGNAL VIDEO CALL ROOM
  // =========================================================================
  if (activeCall) {
    const callUrl =
      activeCall.customLink ||
      buildVideoCallUrl({
        roomCode: activeCall.roomCode,
        userName: currentUserName,
        engine,
        audioOnly,
      });

    return (
      <div className="space-y-3">
        {/* Call Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-[#141821] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setActiveCall(null)}
              className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10"
              title="Leave Call"
            >
              <ArrowLeft className="h-4 w-4 text-[#e5b454]" />
            </button>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">
                {activeCall.title}
              </p>
              <p className="text-[10px] text-emerald-300">
                {engine === "SFU"
                  ? "HD Cloud SFU Server (Strong Multi-Person Signal)"
                  : "Low-Data Turbo Server (Optimized for Slow 4G/Mobile Data)"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(callUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#e5b454]" />
              )}
              {copiedLink ? "Copied" : "Copy Link"}
            </button>
            <a
              href={callUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#e5b454]" />
              Fullscreen
            </a>
            <button
              type="button"
              onClick={() => setActiveCall(null)}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-500"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              Leave
            </button>
          </div>
        </div>

        {/* Signal & Bandwidth Optimizer Bar */}
        {!activeCall.customLink && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0f131b] px-3.5 py-2.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-400">Call Engine:</span>
              <button
                type="button"
                onClick={() => setEngine("LOW_DATA")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition ${
                  engine === "LOW_DATA"
                    ? "bg-emerald-500 text-[#090b10]"
                    : "border border-white/10 bg-[#141821] text-slate-300"
                }`}
              >
                <Signal className="h-3 w-3" />
                Direct 2-Way Turbo (Best)
              </button>
              <button
                type="button"
                onClick={() => setEngine("SFU")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition ${
                  engine === "SFU"
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "border border-white/10 bg-[#141821] text-slate-300"
                }`}
              >
                <Wifi className="h-3 w-3" />
                Multi-Group SFU
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAudioOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                audioOnly
                  ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
                  : "border border-white/10 bg-[#141821] text-slate-300"
              }`}
            >
              {audioOnly ? (
                <>
                  <Mic className="h-3 w-3" /> Audio-Only (Saving Data)
                </>
              ) : (
                <>
                  <VideoOff className="h-3 w-3" /> Switch to Audio-Only
                </>
              )}
            </button>
          </div>
        )}

        {/* Native Camera/Mic Readiness Banner + Live Wave Hand & Reactions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141821] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Interact:
            </span>
            <button
              type="button"
              onClick={() => handleSendCallReaction("👋", "waved / raised hand")}
              className="inline-flex items-center gap-1 rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/15 px-2.5 py-1.5 text-[11px] font-extrabold text-[#e5b454] hover:bg-[#e5b454]/25"
            >
              <Hand className="h-3.5 w-3.5" />
              Wave Hand
            </button>
            <button
              type="button"
              onClick={() => handleSendCallReaction("🙏", "said Amen")}
              className="rounded-xl border border-white/10 bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]"
            >
              🙏 Amen
            </button>
            <button
              type="button"
              onClick={() => handleSendCallReaction("❤️", "sent Love")}
              className="rounded-xl border border-white/10 bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-rose-400"
            >
              ❤️
            </button>
            <button
              type="button"
              onClick={() => handleSendCallReaction("👏", "applauded")}
              className="rounded-xl border border-white/10 bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-emerald-400"
            >
              👏
            </button>
          </div>

          <div className="flex items-center gap-2">
            {mediaCheck === "granted" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Cam &amp; Mic Ready
              </span>
            )}
            {mediaCheck === "denied" && (
              <button
                type="button"
                onClick={() => requestDeviceMediaPermission(audioOnly)}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1 text-[10px] font-extrabold text-[#090b10]"
              >
                <AlertTriangle className="h-3 w-3" />
                Retry Cam/Mic
              </button>
            )}
            <a
              href={callUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-[11px] font-extrabold text-[#090b10] hover:brightness-110"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Full-Screen Call
            </a>
          </div>
        </div>

        {mediaErrorMsg && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-200">
            ⚠️ {mediaErrorMsg}
          </div>
        )}

        {/* Live Floating Wave Hand / Reaction Banner (Visible on BOTH phones!) */}
        {liveReaction && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#e5b454] bg-gradient-to-r from-[#2c210e] via-[#1f180c] to-[#2c210e] px-4 py-2.5 text-center text-sm font-extrabold text-white shadow-xl animate-bounce">
            <span className="text-xl">{liveReaction.emoji}</span>
            <span>
              <span className="text-[#e5b454]">{liveReaction.byName}</span>{" "}
              {liveReaction.label}!
            </span>
          </div>
        )}

        {/* Embedded Video Room Frame (Only mounts AFTER native Cam/Mic unlock!) */}
        <div className="overflow-hidden rounded-3xl border border-white/15 bg-black shadow-2xl">
          {mediaCheck === "checking" ? (
            <div className="flex h-[56vh] min-h-[360px] flex-col items-center justify-center gap-3 p-6 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#e5b454]" />
              <p className="text-sm font-extrabold text-white">
                Preparing Camera &amp; Microphone...
              </p>
              <p className="max-w-xs text-xs text-slate-400">
                Tap <strong>Allow</strong> when your phone asks for Camera and Microphone permission so the other person can see and hear you!
              </p>
            </div>
          ) : (
            <iframe
              key={`${callUrl}-${mediaCheck}`}
              src={callUrl}
              title={activeCall.title}
              allow="camera; microphone; display-capture; fullscreen; autoplay; screen-wake-lock; speaker-selection; picture-in-picture; clipboard-read; clipboard-write"
              allowFullScreen
              className="h-[72vh] min-h-[460px] w-full border-0"
            />
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIDEO CALLS & ONLINE MEETINGS HUB
  // =========================================================================
  const activeRooms = meetings.filter((m) => m.isActive);
  const endedRooms = meetings.filter((m) => !m.isActive);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            Video Calls &amp; Online Meetings
          </h2>
          <p className="text-xs text-slate-400">
            Life Group Online, Leaders Meetings, Prayer Nights &amp; Discipleship Calls
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              unlockRingtoneAudio();
              playLoudIncomingRingtone();
              if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                try {
                  navigator.vibrate([300, 150, 300]);
                } catch {
                  // ignore
                }
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141821] px-3 py-2 text-xs font-bold text-slate-200 hover:border-[#e5b454] hover:text-[#e5b454]"
            title="Test & unlock incoming call ringtone on this phone"
          >
            <Bell className="h-3.5 w-3.5 text-[#e5b454]" />
            Test Ring
          </button>
          <button
            onClick={() => {
              setErrorMsg(null);
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-4 py-2 text-xs font-extrabold text-[#090b10] shadow-md hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            New Video Room
          </button>
        </div>
      </div>

      {/* Signal Technology Info Card */}
      <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-[#0e211a] to-[#141821] p-4 text-xs text-slate-300">
        <p className="flex items-center gap-2 font-extrabold text-emerald-300">
          <Signal className="h-4 w-4" />
          Strong-Signal Cloud SFU + Weak 4G Turbo Built-In
        </p>
        <p className="mt-1 text-[11px] text-slate-300">
          Powered by multi-person Cloud SFU (unlimited time, no login needed) with a 1-tap{" "}
          <strong className="text-white">Weak 4G Turbo</strong> &amp;{" "}
          <strong className="text-white">Audio-Only</strong> switch so every member in {churchName} stays connected clearly even on mobile data!
        </p>
      </div>

      {activeRooms.length === 0 && endedRooms.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-8 text-center">
          <Video className="mx-auto h-10 w-10 text-[#e5b454]/70" />
          <p className="mt-2 text-sm font-bold text-white">
            No online video rooms yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Tap <strong>New Video Room</strong> above to start a Life Group video call, Leadership Meeting, or Online Prayer Night!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeRooms.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Open / Active Video Rooms ({activeRooms.length})
              </h3>
              {activeRooms.map((m) => {
                const isHostOrMod = canModerate || m.createdById === currentUserId;
                return (
                  <div
                    key={m.id}
                    className="rounded-3xl border border-emerald-500/35 bg-[#141821] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[9px] font-extrabold uppercase text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                            OPEN ROOM
                          </span>
                          <span className="rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[9px] font-extrabold text-[#e5b454]">
                            {CATEGORY_LABEL_MAP[m.category] || m.category}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-base font-extrabold text-white">
                          {m.title}
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Host: {m.hostName}
                          {m.scheduledFor ? ` • ${m.scheduledFor}` : ""}
                        </p>
                      </div>

                      {isHostOrMod && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleActive(m)}
                            className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-400 hover:border-amber-400/50 hover:text-amber-300"
                          >
                            End Room
                          </button>
                          <button
                            onClick={() => handleDelete(m.id)}
                            disabled={deletingId === m.id}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          setEngine(
                            m.defaultEngine === "SFU" ? "SFU" : "LOW_DATA"
                          );
                          setAudioOnly(false);
                          setActiveCall({
                            roomCode: m.roomCode,
                            title: m.title,
                            customLink: m.customLink,
                          });
                          setLastSeenReactionTs(Date.now());
                          requestDeviceMediaPermission(false);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-2.5 text-xs font-extrabold text-[#090b10] shadow-md hover:bg-emerald-400"
                      >
                        <Video className="h-4 w-4" />
                        Join Video Call Now
                      </button>
                      <button
                        onClick={() => {
                          setEngine("LOW_DATA");
                          setAudioOnly(true);
                          setActiveCall({
                            roomCode: m.roomCode,
                            title: m.title,
                            customLink: m.customLink,
                          });
                          setLastSeenReactionTs(Date.now());
                          requestDeviceMediaPermission(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-[#0b0e15] px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]"
                        title="Join Audio-Only for weak signal"
                      >
                        <Mic className="h-3.5 w-3.5 text-[#e5b454]" />
                        Audio Only
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {endedRooms.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Past / Closed Rooms ({endedRooms.length})
              </h3>
              {endedRooms.map((m) => {
                const isHostOrMod = canModerate || m.createdById === currentUserId;
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#10141c] px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-300">{m.title}</p>
                      <p className="text-[10px] text-slate-500">
                        {CATEGORY_LABEL_MAP[m.category] || m.category} •{" "}
                        {formatDateTime(m.createdAt)}
                      </p>
                    </div>
                    {isHostOrMod && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          onClick={() => handleToggleActive(m)}
                          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                        >
                          Reopen
                        </button>
                        <button
                          onClick={() => handleDelete(m.id)}
                          disabled={deletingId === m.id}
                          className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE NEW VIDEO ROOM MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateMeeting}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-white/10 bg-[#121620] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Video className="h-4 w-4 text-[#e5b454]" />
                Create Online Video Room
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Meeting / Life Group Room Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Wednesday Life Group Online, Leaders Meeting"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                >
                  {MEETING_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Default Signal Engine
                </label>
                <select
                  value={defaultEngine}
                  onChange={(e) =>
                    setDefaultEngine(e.target.value as "SFU" | "LOW_DATA")
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                >
                  <option value="SFU">HD Cloud SFU (Recommended)</option>
                  <option value="LOW_DATA">Weak 4G Turbo (Low Data)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Schedule Label (Optional)
              </label>
              <input
                type="text"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                placeholder="e.g., Every Wednesday 7:00 PM"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Optional External Link (Leave blank for Built-In Video Call)
              </label>
              <input
                type="url"
                value={customLink}
                onChange={(e) => setCustomLink(e.target.value)}
                placeholder="Optional Google Meet / Zoom link"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-[#090b10] hover:bg-emerald-400 disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Video className="h-4 w-4" />
              )}
              Start &amp; Open Video Call
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

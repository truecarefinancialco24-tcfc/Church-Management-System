"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Loader2,
  PlayCircle,
  Plus,
  Radio,
  Trash2,
  User,
} from "lucide-react";
import { AppScreen, ChurchSermonItem } from "./types";

interface SermonsViewProps {
  churchSlug: string;
  sermons: ChurchSermonItem[];
  canManage: boolean;
  onNavigate: (screen: AppScreen) => void;
  onSermonsChange: (next: ChurchSermonItem[]) => void;
}

function getEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v");
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      if (parsed.pathname.startsWith("/live/") || parsed.pathname.startsWith("/embed/")) {
        const id = parsed.pathname.split("/")[2];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
    }
    if (host === "facebook.com" || host === "m.facebook.com" || host === "fb.watch") {
      return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
        url
      )}&show_text=false`;
    }
  } catch {
    return null;
  }
  return null;
}

export function SermonsView({
  churchSlug,
  sermons,
  canManage,
  onNavigate,
  onSermonsChange,
}: SermonsViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [speaker, setSpeaker] = useState("");
  const [series, setSeries] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [preachedAt, setPreachedAt] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/sermons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          speaker,
          series: series || undefined,
          videoUrl: videoUrl || undefined,
          notes: notes || undefined,
          isLive,
          preachedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not publish service/recording.");
      } else if (data.sermon) {
        onSermonsChange([data.sermon, ...sermons]);
        setTitle("");
        setSpeaker("");
        setSeries("");
        setVideoUrl("");
        setIsLive(false);
        setNotes("");
        setShowAdd(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleLive(sermon: ChurchSermonItem) {
    setBusyId(sermon.id);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/sermons`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: sermon.id, isLive: !sermon.isLive }),
      });
      if (res.ok) {
        onSermonsChange(
          sermons.map((s) =>
            s.id === sermon.id ? { ...s, isLive: !s.isLive } : s
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/sermons?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onSermonsChange(sermons.filter((s) => s.id !== id));
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => onNavigate("home")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Live Services &amp; Recordings
        </button>
        {canManage && (
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
          >
            <Plus className="h-3.5 w-3.5" /> Post Live / Recording
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-[11px] font-semibold text-rose-200">
        <Radio className="h-4 w-4 shrink-0 text-rose-400" />
        <span>
          Watch live Sunday services (YouTube Live / Facebook Live) and sermon recordings right inside your church app!
        </span>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-300">
          {error}
        </div>
      )}

      {showAdd && canManage && (
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-2xl border border-white/10 bg-[#141821] p-4"
        >
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#e5b454]">
            Publish Live Stream or Recorded Message
          </h3>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Service / Sermon Title (e.g., Sunday Worship Service — Walking by Faith)"
            className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              placeholder="Speaker (e.g., Ptr. Cris Gonzales)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <input
              type="text"
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              placeholder="Series (optional, e.g., Greater Harvest)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="YouTube Live / Facebook Live / Recording URL"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <input
              type="date"
              required
              value={preachedAt}
              onChange={(e) => setPreachedAt(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-bold text-rose-200">
            <input
              type="checkbox"
              checked={isLive}
              onChange={(e) => setIsLive(e.target.checked)}
            />
            <span>
              🔴 Mark as LIVE NOW (shows pulsing Live Service banner on Home Dashboard for all members!)
            </span>
          </label>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Sermon outline, Bible verses, or Life Group discussion notes..."
            className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-2.5 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isLive ? "Go Live & Notify Home Screen" : "Publish Recording"}
          </button>
        </form>
      )}

      {sermons.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-10 text-center">
          <PlayCircle className="mx-auto h-8 w-8 text-[#e5b454]/70" />
          <p className="mt-2 text-sm font-bold text-white">
            No live services or recordings yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {canManage
              ? "Click Post Live / Recording above to share YouTube Live, Facebook Live, or recorded Sunday messages inside your church app."
              : "Live worship services and sermon replays from your church will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sermons.map((s) => {
            const embedUrl = getEmbedUrl(s.videoUrl);
            return (
              <div
                key={s.id}
                className={`overflow-hidden rounded-3xl border bg-[#141821] ${
                  s.isLive ? "border-rose-500/60 shadow-lg shadow-rose-500/10" : "border-white/10"
                }`}
              >
                {embedUrl && (
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      src={embedUrl}
                      title={s.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}

                <div className="space-y-2.5 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {s.isLive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                            LIVE NOW
                          </span>
                        )}
                        {s.series && (
                          <span className="rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#e5b454]">
                            {s.series}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Calendar className="h-3 w-3" /> {s.preachedAt}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-white">{s.title}</h3>
                      <p className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                        <User className="h-3.5 w-3.5 text-[#e5b454]" />
                        {s.speaker}
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          disabled={busyId === s.id}
                          onClick={() => handleToggleLive(s)}
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                            s.isLive
                              ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                              : "bg-white/10 text-slate-300 hover:bg-white/20"
                          }`}
                        >
                          {s.isLive ? "End Live" : "Set Live"}
                        </button>
                        <button
                          disabled={busyId === s.id}
                          onClick={() => handleDelete(s.id)}
                          className="rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/15"
                          title="Delete recording"
                        >
                          {busyId === s.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {s.notes && (
                    <p className="whitespace-pre-line rounded-2xl border border-white/5 bg-[#0b0e15] p-3.5 text-xs leading-relaxed text-slate-300">
                      {s.notes}
                    </p>
                  )}

                  {s.videoUrl && (
                    <a
                      href={s.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-[#e5b454] hover:bg-white/15"
                    >
                      <PlayCircle className="h-4 w-4" />
                      Open Video / Livestream Fullscreen
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

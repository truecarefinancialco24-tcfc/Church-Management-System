"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Loader2,
  PlayCircle,
  Plus,
  Sparkles,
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

function getYouTubeEmbedUrl(url: string | null): string | null {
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
  const [preachedAt, setPreachedAt] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
          preachedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not publish sermon.");
      } else if (data.sermon) {
        onSermonsChange([data.sermon, ...sermons]);
        setTitle("");
        setSpeaker("");
        setSeries("");
        setVideoUrl("");
        setNotes("");
        setShowAdd(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/sermons?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onSermonsChange(sermons.filter((s) => s.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => onNavigate("more")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Sermons &amp; Livestream Hub
        </button>
        {canManage && (
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Sermon
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-[#e5b454]/30 bg-[#e5b454]/10 px-3.5 py-2.5 text-[11px] font-semibold text-[#e5b454]">
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>
          Exclusive Custom Add-On enabled for your church — watch Sunday messages, livestreams, and study notes.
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
            Publish Sermon or Livestream Replay
          </h3>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Sermon Title (e.g., Walking by Faith)"
            className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              placeholder="Speaker (e.g., Ptr. Juan Dela Cruz)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <input
              type="text"
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              placeholder="Series (optional, e.g., Book of Romans)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="YouTube or Facebook Live URL (optional)"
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
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Sermon outline, scripture verses, or Life Group discussion questions..."
            className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-2.5 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Publish to Sermons Hub
          </button>
        </form>
      )}

      {sermons.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-10 text-center">
          <PlayCircle className="mx-auto h-8 w-8 text-[#e5b454]/70" />
          <p className="mt-2 text-sm font-bold text-white">No sermons uploaded yet</p>
          <p className="mt-1 text-xs text-slate-400">
            {canManage
              ? "Click Add Sermon above to share YouTube/FB Live replays and message notes."
              : "Your church leadership will post Sunday messages and replays here soon."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sermons.map((s) => {
            const embedUrl = getYouTubeEmbedUrl(s.videoUrl);
            return (
              <div
                key={s.id}
                className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821]"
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
                      <button
                        disabled={deletingId === s.id}
                        onClick={() => handleDelete(s.id)}
                        className="rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/15"
                        title="Delete sermon"
                      >
                        {deletingId === s.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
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
                      Watch Video / Livestream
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

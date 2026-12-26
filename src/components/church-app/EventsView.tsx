"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  Target,
  Users,
  X,
} from "lucide-react";
import { compressImageFile } from "@/lib/image-compress";
import { EventItem } from "./types";

interface EventsViewProps {
  churchSlug: string;
  events: EventItem[];
  canManage: boolean;
  isMember: boolean;
  onEventsChange: (next: EventItem[]) => void;
}

const BANNER_GRADIENTS = [
  "from-[#8c5218] via-[#4a2610] to-[#141821]",
  "from-[#164e63] via-[#1e293b] to-[#141821]",
  "from-[#581c87] via-[#311042] to-[#141821]",
];

export function EventsView({
  churchSlug,
  events,
  canManage,
  isMember,
  onEventsChange,
}: EventsViewProps) {
  const [tab, setTab] = useState<"upcoming" | "goals" | "past">("upcoming");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [updatingGoalId, setUpdatingGoalId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [eventKind, setEventKind] = useState<"EVENT" | "GOAL_PLAN">("EVENT");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [startAt, setStartAt] = useState("");
  const [description, setDescription] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [progressPercent, setProgressPercent] = useState(0);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const now = Date.now() - 86400000;
  const calendarEvents = events.filter((e) => e.eventKind !== "GOAL_PLAN");
  const goalPlans = events.filter((e) => e.eventKind === "GOAL_PLAN");

  const visibleEvents = calendarEvents.filter((e) =>
    tab === "upcoming"
      ? new Date(e.startAt).getTime() >= now
      : new Date(e.startAt).getTime() < now
  );

  async function handleToggleRegister(ev: EventItem) {
    if (!isMember) return;
    setTogglingId(ev.id);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/events/${ev.id}/register`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = await res.json();
        onEventsChange(
          events.map((e) =>
            e.id === ev.id
              ? { ...e, isRegistered: data.registered, registeredCount: data.count }
              : e
          )
        );
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function handleUpdateProgress(ev: EventItem, nextPct: number) {
    if (!canManage) return;
    setUpdatingGoalId(ev.id);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/events`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: ev.id, progressPercent: nextPct }),
      });
      if (res.ok) {
        onEventsChange(
          events.map((e) =>
            e.id === ev.id ? { ...e, progressPercent: nextPct } : e
          )
        );
      }
    } finally {
      setUpdatingGoalId(null);
    }
  }

  async function handlePosterUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 960,
        maxHeight: 480,
        quality: 0.82,
      });
      setPosterUrl(compressed);
    } catch {
      // ignore invalid file
    }
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventKind,
          title,
          location: location || undefined,
          startAt,
          description: description || undefined,
          goalTarget: eventKind === "GOAL_PLAN" ? goalTarget || undefined : undefined,
          progressPercent: eventKind === "GOAL_PLAN" ? progressPercent : 0,
          posterUrl: eventKind === "EVENT" ? posterUrl : null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.event) {
        onEventsChange([
          ...events,
          {
            id: data.event.id,
            title: data.event.title,
            description: data.event.description,
            location: data.event.location,
            category: data.event.category || "WORSHIP",
            eventKind: data.event.eventKind || eventKind,
            goalTarget: data.event.goalTarget || null,
            progressPercent: data.event.progressPercent ?? 0,
            posterUrl: data.event.posterUrl || null,
            startAt: data.event.startAt,
            registeredCount: 0,
            isRegistered: false,
          },
        ]);
        setTitle("");
        setLocation("");
        setStartAt("");
        setDescription("");
        setGoalTarget("");
        setProgressPercent(0);
        setPosterUrl(null);
        setShowCreate(false);
        if (eventKind === "GOAL_PLAN") setTab("goals");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            Events, Goals &amp; Plans
          </h2>
          <p className="text-[11px] text-slate-400">
            Church calendar events &amp; ministry goals/action plans
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => {
              setEventKind(tab === "goals" ? "GOAL_PLAN" : "EVENT");
              setShowCreate(true);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e5b454] text-[#090b10] shadow-md transition hover:brightness-110"
            title="Create Event or Goal"
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Sub-tabs: Upcoming | Goals & Plans | Past */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-1 text-xs font-bold">
        <button
          onClick={() => setTab("upcoming")}
          className={`rounded-xl py-2 transition ${
            tab === "upcoming"
              ? "bg-[#e5b454] text-[#090b10]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Upcoming
        </button>
        <button
          onClick={() => setTab("goals")}
          className={`rounded-xl py-2 transition ${
            tab === "goals"
              ? "bg-[#e5b454] text-[#090b10]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Goals &amp; Plans ({goalPlans.length})
        </button>
        <button
          onClick={() => setTab("past")}
          className={`rounded-xl py-2 transition ${
            tab === "past"
              ? "bg-[#e5b454] text-[#090b10]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Past
        </button>
      </div>

      {/* GOALS & MINISTRY PLANS TAB */}
      {tab === "goals" ? (
        goalPlans.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-8 text-center">
            <Target className="mx-auto h-8 w-8 text-[#e5b454]/70" />
            <p className="mt-2 text-sm font-bold text-white">
              No Church Goals or Plans yet
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {canManage
                ? "Tap + above to add quarterly/yearly church goals, soul-winning targets, or building plans."
                : "Church goals and action plans posted by your Pastor will appear here."}
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {goalPlans.map((g) => {
              const targetDate = new Date(g.startAt).toLocaleDateString("en-PH", {
                month: "short",
                day: "numeric",
                year: "numeric",
              });
              return (
                <div
                  key={g.id}
                  className="space-y-3 rounded-3xl border border-[#e5b454]/25 bg-[#141821] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#e5b454]">
                        <Target className="h-3 w-3" /> GOAL / PLAN • Target: {targetDate}
                      </span>
                      <h3 className="mt-1.5 text-base font-extrabold text-white">
                        {g.title}
                      </h3>
                    </div>
                    <span className="shrink-0 font-mono text-lg font-extrabold text-[#e5b454]">
                      {g.progressPercent}%
                    </span>
                  </div>

                  {g.goalTarget && (
                    <p className="rounded-xl border border-white/5 bg-[#0b0e15] px-3 py-2 text-xs text-slate-200">
                      <strong className="text-[#e5b454]">Target:</strong> {g.goalTarget}
                    </p>
                  )}

                  {g.description && (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                      {g.description}
                    </p>
                  )}

                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b0e15]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#b88428] to-[#f0c76e] transition-all"
                      style={{ width: `${g.progressPercent}%` }}
                    />
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Update Progress:
                      </span>
                      {[0, 25, 50, 75, 100].map((pct) => (
                        <button
                          key={pct}
                          disabled={updatingGoalId === g.id}
                          onClick={() => handleUpdateProgress(g, pct)}
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${
                            g.progressPercent === pct
                              ? "bg-[#e5b454] text-[#090b10]"
                              : "bg-white/10 text-slate-300 hover:bg-white/20"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : visibleEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#141821] p-8 text-center text-xs text-slate-400">
          No {tab} church events yet.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleEvents.map((ev, idx) => {
            const d = new Date(ev.startAt);
            const day = d.getDate();
            const month = d
              .toLocaleString("en-US", { month: "short" })
              .toUpperCase();
            const fullDate = d.toLocaleDateString("en-PH", {
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            const time = d.toLocaleTimeString("en-PH", {
              hour: "numeric",
              minute: "2-digit",
            });
            const grad = BANNER_GRADIENTS[idx % BANNER_GRADIENTS.length];

            return (
              <div
                key={ev.id}
                className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821] shadow-lg"
              >
                <div
                  className={`relative flex h-36 flex-col justify-between bg-gradient-to-br ${grad} p-4`}
                >
                  {ev.posterUrl && (
                    <>
                      <img
                        src={ev.posterUrl}
                        alt={ev.title}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#090b10]/90 via-[#090b10]/45 to-[#090b10]/30" />
                    </>
                  )}
                  <div className="relative z-10 flex items-start justify-between">
                    <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-black/55 backdrop-blur-sm text-white">
                      <span className="text-base font-extrabold leading-none">
                        {day}
                      </span>
                      <span className="mt-0.5 text-[10px] font-bold text-[#e5b454]">
                        {month}
                      </span>
                    </div>
                    <span className="rounded-full bg-black/50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#e5b454]">
                      {ev.category}
                    </span>
                  </div>
                  <h3 className="relative z-10 text-xl font-extrabold uppercase tracking-wide text-white drop-shadow">
                    {ev.title}
                  </h3>
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      {fullDate} • {time}
                    </p>
                    {ev.location && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                        <MapPin className="h-3.5 w-3.5 text-[#e5b454]" />
                        {ev.location}
                      </p>
                    )}
                    {ev.description && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-400">
                        {ev.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Users className="h-3.5 w-3.5 text-[#e5b454]" />
                      {ev.registeredCount} Registered
                    </span>

                    {isMember && tab === "upcoming" && (
                      <button
                        disabled={togglingId === ev.id}
                        onClick={() => handleToggleRegister(ev)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                          ev.isRegistered
                            ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "bg-[#e5b454] text-[#090b10] hover:brightness-110"
                        }`}
                      >
                        {ev.isRegistered ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Registered
                          </>
                        ) : (
                          "Register"
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Event OR Goal/Plan Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {eventKind === "GOAL_PLAN"
                  ? "Add Church Goal / Action Plan"
                  : "Create Church Event"}
              </h3>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Event vs Goal/Plan Switcher */}
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[#0b0e15] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setEventKind("EVENT")}
                className={`rounded-lg py-2 ${
                  eventKind === "EVENT"
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "text-slate-400"
                }`}
              >
                Church Event
              </button>
              <button
                type="button"
                onClick={() => setEventKind("GOAL_PLAN")}
                className={`rounded-lg py-2 ${
                  eventKind === "GOAL_PLAN"
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "text-slate-400"
                }`}
              >
                Goal / Action Plan
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  eventKind === "GOAL_PLAN"
                    ? "Goal / Plan Title (e.g., 2026 Harvest Vision)"
                    : "Event Title (e.g., Vision Night)"
                }
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />

              {eventKind === "GOAL_PLAN" ? (
                <>
                  <input
                    type="text"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    placeholder="Specific Target (e.g., Plant 3 Life Groups & 100 Souls)"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-400">
                      Target Completion Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={startAt}
                      onChange={(e) => setStartAt(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-400">
                      Current Progress: {progressPercent}%
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={progressPercent}
                      onChange={(e) => setProgressPercent(Number(e.target.value))}
                      className="w-full accent-[#e5b454]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Venue / Location"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                  <input
                    type="datetime-local"
                    required
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                      Event Poster Image (Optional)
                    </label>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-[#0b0e15] px-3.5 py-2.5 text-xs font-bold text-slate-300 hover:border-[#e5b454]/50">
                      <ImageIcon className="h-4 w-4 text-[#e5b454]" />
                      <span>
                        {posterUrl ? "Poster attached ✓ (click to change)" : "Upload Event Banner"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePosterUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </>
              )}

              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  eventKind === "GOAL_PLAN"
                    ? "Action steps, prayer points, and team assignments..."
                    : "Description (optional)"
                }
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {eventKind === "GOAL_PLAN" ? "Save Goal / Plan" : "Publish Event"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

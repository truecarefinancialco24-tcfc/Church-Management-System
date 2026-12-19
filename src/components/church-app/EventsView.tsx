"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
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
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [startAt, setStartAt] = useState("");
  const [description, setDescription] = useState("");
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const now = Date.now() - 86400000;
  const visible = events.filter((e) =>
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
          title,
          location: location || undefined,
          startAt,
          description: description || undefined,
          posterUrl,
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
        setPosterUrl(null);
        setShowCreate(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold text-white">Events</h2>
        {canManage && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e5b454] text-[#090b10] shadow-md transition hover:brightness-110"
            title="Create Event"
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Upcoming | Past Tabs (Mockup Screen 7) */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#141821] p-1">
        <button
          onClick={() => setTab("upcoming")}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            tab === "upcoming"
              ? "bg-[#e5b454] text-[#090b10]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Upcoming
        </button>
        <button
          onClick={() => setTab("past")}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            tab === "past"
              ? "bg-[#e5b454] text-[#090b10]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Past
        </button>
      </div>

      {/* Event Poster Cards */}
      <div className="space-y-4">
        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#121620] p-10 text-center text-xs text-slate-400">
            No {tab} events found.
          </div>
        ) : (
          visible.map((ev, idx) => {
            const d = new Date(ev.startAt);
            const day = d.getDate().toString().padStart(2, "0");
            const month = d
              .toLocaleDateString("en-US", { month: "short" })
              .toUpperCase();
            const fullDate = d.toLocaleDateString("en-PH", {
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            });

            return (
              <div
                key={ev.id}
                className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821] shadow-lg"
              >
                {/* Poster Banner Header (Supports Custom Uploaded Event Photo!) */}
                <div
                  className={`relative flex h-32 flex-col justify-between overflow-hidden bg-gradient-to-br p-4 ${
                    BANNER_GRADIENTS[idx % BANNER_GRADIENTS.length]
                  }`}
                >
                  {ev.posterUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ev.posterUrl}
                        alt={ev.title}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/25" />
                    </>
                  )}
                  <div className="relative z-10 flex items-start justify-between">
                    <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-[#f5efe6] text-[#090b10] shadow">
                      <span className="text-base font-extrabold leading-none">{day}</span>
                      <span className="text-[10px] font-bold">{month}</span>
                    </div>
                    <span className="rounded-full bg-black/50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#e5b454] backdrop-blur-sm">
                      {ev.category}
                    </span>
                  </div>
                  <h3 className="relative z-10 text-lg font-extrabold tracking-wide text-white drop-shadow">
                    {ev.title.toUpperCase()}
                  </h3>
                </div>

                {/* Details + Register CTA */}
                <div className="p-4">
                  <p className="text-sm font-bold text-white">{ev.title}</p>
                  <p className="mt-0.5 text-xs text-[#e5b454]">{fullDate}</p>
                  {ev.location && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {ev.location}
                    </p>
                  )}
                  {ev.description && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      {ev.description}
                    </p>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Users className="h-3.5 w-3.5 text-[#e5b454]" />
                      {ev.registeredCount} Registered
                    </span>

                    {tab === "upcoming" && (
                      <button
                        disabled={!isMember || togglingId === ev.id}
                        onClick={() => handleToggleRegister(ev)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                          ev.isRegistered
                            ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "bg-[#e5b454] text-[#090b10] hover:brightness-110"
                        } disabled:opacity-50`}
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
          })
        )}
      </div>

      {/* Add Event Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121620] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create Church Event</h3>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="space-y-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event Title (e.g., Vision: Activated)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <input
                type="datetime-local"
                required
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Venue / Location"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Event description..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-[#0b0e15] px-4 py-3 text-xs font-semibold text-slate-300 hover:bg-white/5">
                <ImageIcon className="h-4 w-4 text-[#e5b454]" />
                <span>
                  {posterUrl
                    ? "Event Poster Attached ✓ (click to change)"
                    : "Upload Event Poster Photo (Optional)"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePosterUpload}
                  className="hidden"
                />
              </label>
              {posterUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={posterUrl}
                  alt="Poster preview"
                  className="h-24 w-full rounded-xl object-cover ring-1 ring-white/15"
                />
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Publish Event
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

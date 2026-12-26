"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Baby,
  CalendarDays,
  HandHeart,
  Loader2,
  Mic2,
  Music,
  Plus,
  Printer,
  Radio,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { AppScreen, ChurchInfo, MemberItem, ServiceRosterItem } from "./types";

interface RosterViewProps {
  church: ChurchInfo;
  rosters: ServiceRosterItem[];
  members: MemberItem[];
  canManage: boolean;
  onNavigate: (screen: AppScreen) => void;
  onRostersChange: (next: ServiceRosterItem[]) => void;
}

function getNextSundayIso(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 0 : 7 - day;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, "0");
  const d = String(target.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatRosterDate(dateStr: string) {
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return {
      day: String(dt.getDate()),
      month: dt.toLocaleString("en-US", { month: "short" }).toUpperCase(),
      weekday: dt.toLocaleString("en-US", { weekday: "long" }),
      full: dt.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    };
  }
  return { day: "—", month: "SVC", weekday: "", full: dateStr };
}

export function RosterView({
  church,
  rosters,
  members,
  canManage,
  onNavigate,
  onRostersChange,
}: RosterViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [serviceDate, setServiceDate] = useState(getNextSundayIso);
  const [serviceTitle, setServiceTitle] = useState("Sunday Worship Service");
  const [preacher, setPreacher] = useState("");
  const [worshipLeader, setWorshipLeader] = useState("");
  const [musicians, setMusicians] = useState("");
  const [ushers, setUshers] = useState("");
  const [mediaSound, setMediaSound] = useState("");
  const [kidsMinistry, setKidsMinistry] = useState("");
  const [intercessors, setIntercessors] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const upcoming = [...rosters]
    .filter((r) => r.serviceDate >= todayIso)
    .sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));
  const past = [...rosters]
    .filter((r) => r.serviceDate < todayIso)
    .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate));

  async function handleSaveRoster(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/roster`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceDate,
          serviceTitle,
          preacher: preacher.trim() || undefined,
          worshipLeader: worshipLeader.trim() || undefined,
          musicians: musicians.trim() || undefined,
          ushers: ushers.trim() || undefined,
          mediaSound: mediaSound.trim() || undefined,
          kidsMinistry: kidsMinistry.trim() || undefined,
          intercessors: intercessors.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not schedule service roster.");
      } else if (data.roster) {
        const created: ServiceRosterItem = {
          id: data.roster.id,
          serviceDate: data.roster.serviceDate,
          serviceTitle: data.roster.serviceTitle,
          preacher: data.roster.preacher,
          worshipLeader: data.roster.worshipLeader,
          musicians: data.roster.musicians,
          ushers: data.roster.ushers,
          mediaSound: data.roster.mediaSound,
          kidsMinistry: data.roster.kidsMinistry,
          intercessors: data.roster.intercessors,
          notes: data.roster.notes,
          createdAt: data.roster.createdAt,
        };
        onRostersChange([created, ...rosters]);
        setPreacher("");
        setWorshipLeader("");
        setMusicians("");
        setUshers("");
        setMediaSound("");
        setKidsMinistry("");
        setIntercessors("");
        setNotes("");
        setShowAdd(false);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/churches/${church.slug}/roster?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onRostersChange(rosters.filter((r) => r.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  }

  function renderRosterCard(item: ServiceRosterItem, isUpcoming: boolean) {
    const dt = formatRosterDate(item.serviceDate);
    const roles = [
      { label: "Preacher / Speaker", value: item.preacher, icon: Mic2, accent: "text-[#e5b454]" },
      { label: "Worship Leader", value: item.worshipLeader, icon: Music, accent: "text-emerald-400" },
      { label: "Musicians / Band", value: item.musicians, icon: Users, accent: "text-sky-400" },
      { label: "Ushers & Welcome", value: item.ushers, icon: UserCheck, accent: "text-purple-400" },
      { label: "Media, Lights & Sound", value: item.mediaSound, icon: Radio, accent: "text-rose-400" },
      { label: "Kids Ministry", value: item.kidsMinistry, icon: Baby, accent: "text-amber-300" },
      { label: "Prayer Intercessors", value: item.intercessors, icon: HandHeart, accent: "text-teal-400" },
    ].filter((r) => r.value);

    return (
      <div
        key={item.id}
        className={`print-light print-break-inside-avoid rounded-3xl border p-4 sm:p-5 space-y-3.5 ${
          isUpcoming
            ? "border-[#e5b454]/35 bg-[#141821]"
            : "border-white/10 bg-[#10141c] opacity-90"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#e5b454]/15 text-[#e5b454]">
              <span className="text-base font-extrabold leading-none">{dt.day}</span>
              <span className="mt-0.5 text-[10px] font-bold">{dt.month}</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="truncate text-sm font-extrabold text-white">
                  {item.serviceTitle}
                </h4>
                {isUpcoming && (
                  <span className="no-print rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-extrabold uppercase text-emerald-300">
                    Upcoming
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {dt.weekday ? `${dt.weekday} • ` : ""}
                {dt.full}
              </p>
            </div>
          </div>

          {canManage && (
            <button
              onClick={() => handleDelete(item.id)}
              disabled={deletingId === item.id}
              className="no-print rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400"
              title="Delete roster"
            >
              {deletingId === item.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {roles.length === 0 ? (
          <p className="text-xs text-slate-400">No volunteer roles assigned yet.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {roles.map((r) => {
              const Icon = r.icon;
              return (
                <div
                  key={r.label}
                  className="rounded-2xl border border-white/5 bg-[#0b0e15] px-3.5 py-2.5"
                >
                  <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    <Icon className={`h-3.5 w-3.5 ${r.accent}`} />
                    {r.label}
                  </p>
                  <p className="mt-1 text-xs font-bold text-white">{r.value}</p>
                </div>
              );
            })}
          </div>
        )}

        {item.notes && (
          <div className="rounded-xl border border-white/5 bg-[#0b0e15]/70 px-3.5 py-2.5 text-[11px] text-slate-300">
            <span className="font-bold text-[#e5b454]">Service Notes: </span>
            {item.notes}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Print-only Formal Church Header */}
      <div className="print-only mb-4 border-b-2 border-slate-300 pb-3 text-center">
        <h1 className="text-xl font-extrabold uppercase tracking-wide">
          {church.name}
        </h1>
        <p className="text-xs text-slate-600">
          Volunteer &amp; Sunday Service Roster
          {church.city ? ` • ${church.city}` : ""}
        </p>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => onNavigate("more")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white hover:text-[#e5b454]"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" />
          Volunteer &amp; Sunday Roster
        </button>

        <div className="flex items-center gap-2">
          {rosters.length > 0 && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
            >
              <Printer className="h-3.5 w-3.5 text-[#e5b454]" />
              Print
            </button>
          )}
          {canManage && (
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3.5 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Plus className="h-3.5 w-3.5" />
              Schedule Service
            </button>
          )}
        </div>
      </div>

      <div className="no-print rounded-2xl border border-[#e5b454]/25 bg-gradient-to-r from-[#241c0f] to-[#141821] p-4 text-xs text-slate-300">
        <p className="font-extrabold text-[#e5b454]">
          Sunday Service Lineup &amp; Ministry Assignments
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Assign your Preacher, Worship Leader, Musicians, Ushers, Media/Sound, Kids Ministry, and Prayer Intercessors every week so every volunteer knows their schedule in advance.
        </p>
      </div>

      {rosters.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-8 text-center">
          <CalendarDays className="mx-auto h-9 w-9 text-[#e5b454]/70" />
          <p className="mt-2 text-sm font-bold text-white">
            No Sunday Service Roster scheduled yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {canManage
              ? 'Tap "Schedule Service" above to post this Sunday\'s Worship Team, Preacher, Ushers, and Media lineup.'
              : "Your pastors and ministry leaders will post upcoming service assignments here."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {upcoming.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#e5b454]">
                Upcoming Services ({upcoming.length})
              </h3>
              {upcoming.map((item) => renderRosterCard(item, true))}
            </div>
          )}

          {past.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Past Service Schedules ({past.length})
              </h3>
              {past.map((item) => renderRosterCard(item, false))}
            </div>
          )}
        </div>
      )}

      {/* Schedule Service Modal */}
      {showAdd && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Schedule Sunday Service Roster
              </h3>
              <button
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            <datalist id="church-member-names-roster">
              {members.map((m) => (
                <option key={m.id} value={m.fullName} />
              ))}
            </datalist>

            <form onSubmit={handleSaveRoster} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Service Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Service Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceTitle}
                    onChange={(e) => setServiceTitle(e.target.value)}
                    placeholder="Sunday Worship Service"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Preacher / Speaker
                </label>
                <input
                  type="text"
                  list="church-member-names-roster"
                  value={preacher}
                  onChange={(e) => setPreacher(e.target.value)}
                  placeholder="e.g., Pastor Cris Gonzales"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Worship Leader
                </label>
                <input
                  type="text"
                  list="church-member-names-roster"
                  value={worshipLeader}
                  onChange={(e) => setWorshipLeader(e.target.value)}
                  placeholder="e.g., Sis. Joy + Backup Singers"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Musicians / Band
                </label>
                <input
                  type="text"
                  list="church-member-names-roster"
                  value={musicians}
                  onChange={(e) => setMusicians(e.target.value)}
                  placeholder="Keys, Guitar, Bass, Drums..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Ushers &amp; Welcome
                  </label>
                  <input
                    type="text"
                    list="church-member-names-roster"
                    value={ushers}
                    onChange={(e) => setUshers(e.target.value)}
                    placeholder="Usher team names"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Media &amp; Sound
                  </label>
                  <input
                    type="text"
                    list="church-member-names-roster"
                    value={mediaSound}
                    onChange={(e) => setMediaSound(e.target.value)}
                    placeholder="Sound, Slides, Live Cam"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Kids Ministry
                  </label>
                  <input
                    type="text"
                    list="church-member-names-roster"
                    value={kidsMinistry}
                    onChange={(e) => setKidsMinistry(e.target.value)}
                    placeholder="Teachers / helpers"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Prayer Intercessors
                  </label>
                  <input
                    type="text"
                    list="church-member-names-roster"
                    value={intercessors}
                    onChange={(e) => setIntercessors(e.target.value)}
                    placeholder="Pre-service prayer lead"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Call Time / Rehearsal Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Sound check at 8:00 AM, Worship practice Saturday 4 PM"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Service Roster
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

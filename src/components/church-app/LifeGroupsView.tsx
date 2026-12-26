"use client";

import { useState } from "react";
import {
  ChevronRight,
  Clock,
  Loader2,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import {
  LIFE_GROUP_CATEGORIES,
  LIFE_GROUP_CATEGORY_LABELS,
} from "@/lib/format";
import { LifeGroupItem } from "./types";

interface LifeGroupsViewProps {
  churchSlug: string;
  groups: LifeGroupItem[];
  currentMembershipId: string | null;
  canManage: boolean;
  onGroupsChange: (next: LifeGroupItem[]) => void;
  onStartGroupVideoCall?: (room: { roomCode: string; title: string }) => void;
}

const GROUP_COLORS = [
  "#e5b454",
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#f43f5e",
  "#f97316",
];

export function LifeGroupsView({
  churchSlug,
  groups,
  currentMembershipId,
  canManage,
  onGroupsChange,
  onStartGroupVideoCall,
}: LifeGroupsViewProps) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("LIFE_GROUP");
  const [leaderName, setLeaderName] = useState("");
  const [schedule, setSchedule] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#e5b454");
  const [saving, setSaving] = useState(false);

  const filtered = groups.filter((g) => {
    if (catFilter !== "ALL" && g.category !== catFilter) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const catLabel = (LIFE_GROUP_CATEGORY_LABELS[g.category] || g.category).toLowerCase();
    return (
      g.name.toLowerCase().includes(q) ||
      (g.leaderName && g.leaderName.toLowerCase().includes(q)) ||
      catLabel.includes(q)
    );
  });

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/life-groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          color,
          leaderName: leaderName || undefined,
          schedule: schedule || undefined,
          description: description || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.group) {
        onGroupsChange([
          ...groups,
          {
            id: data.group.id,
            name: data.group.name,
            category: data.group.category,
            color: data.group.color,
            leaderName: data.group.leaderName,
            schedule: data.group.schedule,
            description: data.group.description,
            memberIds: [],
            memberNames: [],
          },
        ]);
        setName("");
        setLeaderName("");
        setSchedule("");
        setDescription("");
        setShowCreate(false);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSelf(group: LifeGroupItem) {
    if (!currentMembershipId) return;
    setTogglingId(group.id);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/life-groups`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lifeGroupId: group.id,
          membershipId: currentMembershipId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onGroupsChange(
          groups.map((g) => {
            if (g.id !== group.id) return g;
            const nextIds = data.joined
              ? [...g.memberIds, currentMembershipId]
              : g.memberIds.filter((id) => id !== currentMembershipId);
            return { ...g, memberIds: nextIds };
          })
        );
      }
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            Life Groups &amp; Ministries
          </h2>
          <p className="text-[11px] text-slate-400">
            Cell groups, Youth, Kids, Women, Men, Worship, Media &amp; Prayer teams
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e5b454] text-[#090b10] shadow-md transition hover:brightness-110"
            title="Create Group / Ministry"
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search groups, ministries, or leaders..."
          className="w-full rounded-2xl border border-white/10 bg-[#141821] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
        />
      </div>

      {/* Category Filter Scroll Row */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => setCatFilter("ALL")}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
            catFilter === "ALL"
              ? "bg-[#e5b454] text-[#090b10]"
              : "border border-white/10 bg-[#141821] text-slate-300"
          }`}
        >
          All ({groups.length})
        </button>
        {LIFE_GROUP_CATEGORIES.map((cat) => {
          const count = groups.filter((g) => g.category === cat.value).length;
          if (count === 0 && catFilter !== cat.value) return null;
          return (
            <button
              key={cat.value}
              onClick={() => setCatFilter(cat.value)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                catFilter === cat.value
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#141821] text-slate-300"
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Color-Coded Group Cards */}
      <div className="space-y-3">
        {filtered.map((g) => {
          const isExpanded = expandedId === g.id;
          const isMember = currentMembershipId
            ? g.memberIds.includes(currentMembershipId)
            : false;

          return (
            <div
              key={g.id}
              className="overflow-hidden rounded-2xl border border-white/10 bg-[#141821] transition hover:border-white/20"
            >
              <button
                onClick={() => setExpandedId(isExpanded ? null : g.id)}
                className="flex w-full items-center justify-between p-4 text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[#090b10] shadow-md"
                    style={{ backgroundColor: g.color }}
                  >
                    <UsersRound className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-bold text-white">{g.name}</h3>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#e5b454]">
                        {LIFE_GROUP_CATEGORY_LABELS[g.category] || g.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      {g.memberIds.length} Member{g.memberIds.length === 1 ? "" : "s"}
                    </p>
                    {g.leaderName && (
                      <p className="truncate text-[11px] text-slate-400">
                        Leader: {g.leaderName}
                      </p>
                    )}
                  </div>
                </div>
                <ChevronRight
                  className={`h-4 w-4 shrink-0 text-slate-500 transition ${
                    isExpanded ? "rotate-90 text-[#e5b454]" : ""
                  }`}
                />
              </button>

              {isExpanded && (
                <div className="border-t border-white/10 bg-[#0d1017] px-4 py-3.5 space-y-3">
                  {g.schedule && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-[#e5b454]" />
                      {g.schedule}
                    </p>
                  )}
                  {g.description && (
                    <p className="text-xs text-slate-400">{g.description}</p>
                  )}
                  {g.memberNames.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {g.memberNames.map((n, idx) => (
                        <span
                          key={idx}
                          className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-slate-200"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  )}
                  {currentMembershipId && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        disabled={togglingId === g.id}
                        onClick={() => handleToggleSelf(g)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                          isMember
                            ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "bg-[#e5b454] text-[#090b10]"
                        }`}
                      >
                        {isMember ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Joined (Tap to Leave)
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            Join This Group
                          </>
                        )}
                      </button>

                      {onStartGroupVideoCall && (
                        <button
                          type="button"
                          onClick={() =>
                            onStartGroupVideoCall({
                              roomCode: `ch1lg-${g.id.slice(-10)}`,
                              title: `${g.name} — Online Video Call`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-[#090b10] hover:bg-emerald-400"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Join Group Video Call
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Create Life Group / Ministry Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121620] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Create Life Group or Ministry
              </h3>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateGroup} className="space-y-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Group / Ministry Name (e.g., Worship Team, Women's Ministry)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Ministry Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white"
                >
                  {LIFE_GROUP_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={leaderName}
                onChange={(e) => setLeaderName(e.target.value)}
                placeholder="Leader Name"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <input
                type="text"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="Schedule (e.g., Wednesdays 7:00 PM)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description / purpose (optional)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
              />
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-slate-400">Badge Color:</span>
                {GROUP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`h-6 w-6 rounded-full transition ${
                      color === c
                        ? "ring-2 ring-white ring-offset-2 ring-offset-[#121620]"
                        : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Group
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

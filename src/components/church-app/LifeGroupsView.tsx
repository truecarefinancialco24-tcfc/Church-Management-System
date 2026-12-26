"use client";

import { useState } from "react";
import {
  Check,
  ChevronRight,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import {
  LIFE_GROUP_CATEGORIES,
  LIFE_GROUP_CATEGORY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
} from "@/lib/format";
import { LifeGroupItem, MemberItem } from "./types";

interface LifeGroupsViewProps {
  churchSlug: string;
  groups: LifeGroupItem[];
  members: MemberItem[];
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
  members,
  currentMembershipId,
  canManage,
  onGroupsChange,
  onStartGroupVideoCall,
}: LifeGroupsViewProps) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  // Create or Edit Life Group Modal
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("LIFE_GROUP");
  const [leaderName, setLeaderName] = useState("");
  const [schedule, setSchedule] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#e5b454");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Manage Members Modal (Pastors & Leaders pick who to add/remove in a Life Group!)
  const [manageMembersGroupId, setManageMembersGroupId] = useState<string | null>(
    null
  );
  const [memberSearch, setMemberSearch] = useState("");

  const approvedMembers = members.filter(
    (m) => m.memberStatus !== "PENDING_APPROVAL"
  );
  const manageMembersGroup = manageMembersGroupId
    ? groups.find((g) => g.id === manageMembersGroupId) || null
    : null;

  const filtered = groups.filter((g) => {
    if (catFilter !== "ALL" && g.category !== catFilter) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const catLabel = (
      LIFE_GROUP_CATEGORY_LABELS[g.category] || g.category
    ).toLowerCase();
    return (
      g.name.toLowerCase().includes(q) ||
      (g.leaderName && g.leaderName.toLowerCase().includes(q)) ||
      catLabel.includes(q)
    );
  });

  function openCreateModal(presetCategory?: string, presetName?: string, presetColor?: string) {
    setEditingGroupId(null);
    setName(presetName || "");
    setCategory(presetCategory || "LIFE_GROUP");
    setLeaderName("");
    setSchedule("");
    setDescription("");
    setColor(presetColor || "#e5b454");
    setModalError(null);
    setShowGroupModal(true);
  }

  function openEditModal(g: LifeGroupItem) {
    setEditingGroupId(g.id);
    setName(g.name);
    setCategory(g.category || "LIFE_GROUP");
    setLeaderName(g.leaderName || "");
    setSchedule(g.schedule || "");
    setDescription(g.description || "");
    setColor(g.color || "#e5b454");
    setModalError(null);
    setShowGroupModal(true);
  }

  async function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      const isEdit = Boolean(editingGroupId);
      const res = await fetch(`/api/churches/${churchSlug}/life-groups`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { lifeGroupId: editingGroupId } : {}),
          name: name.trim(),
          category,
          color,
          leaderName: leaderName.trim() || null,
          schedule: schedule.trim() || null,
          description: description.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Could not save Life Group.");
        return;
      }
      if (isEdit && data.group) {
        onGroupsChange(
          groups.map((g) =>
            g.id === editingGroupId
              ? {
                  ...g,
                  name: data.group.name,
                  category: data.group.category,
                  color: data.group.color,
                  leaderName: data.group.leaderName,
                  schedule: data.group.schedule,
                  description: data.group.description,
                }
              : g
          )
        );
      } else if (data.group) {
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
      }
      setShowGroupModal(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteGroup(groupId: string) {
    setDeletingId(groupId);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/life-groups?lifeGroupId=${encodeURIComponent(
          groupId
        )}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onGroupsChange(groups.filter((g) => g.id !== groupId));
        if (expandedId === groupId) setExpandedId(null);
        setShowGroupModal(false);
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleToggleMembership(
    group: LifeGroupItem,
    membershipId: string,
    fallbackName?: string
  ) {
    const key = `${group.id}:${membershipId}`;
    setTogglingKey(key);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/life-groups`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lifeGroupId: group.id,
          membershipId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const resolvedName =
          data.memberName ||
          fallbackName ||
          members.find((m) => m.id === membershipId)?.fullName ||
          "Member";

        onGroupsChange(
          groups.map((g) => {
            if (g.id !== group.id) return g;
            const nextIds = data.joined
              ? Array.from(new Set([...g.memberIds, membershipId]))
              : g.memberIds.filter((id) => id !== membershipId);
            const nextNames = nextIds.map(
              (id) =>
                members.find((m) => m.id === id)?.fullName ||
                (id === membershipId ? resolvedName : "Member")
            );
            return { ...g, memberIds: nextIds, memberNames: nextNames };
          })
        );
      }
    } finally {
      setTogglingKey(null);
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
            onClick={() => openCreateModal()}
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

      {/* ALL Ministry Categories Always Visible (Women's, Men's, Youth, Kids, Worship, Media, Prayer, etc.) */}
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
          return (
            <button
              key={cat.value}
              onClick={() => setCatFilter(cat.value)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                catFilter === cat.value
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#141821] text-slate-300 hover:border-[#e5b454]/40"
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Quick-Add Core Ministries Bar for Pastors & Leaders */}
      {canManage &&
        catFilter === "ALL" &&
        (() => {
          const quickPresets = [
            { cat: "WOMEN", name: "Women's Ministry", color: "#f43f5e" },
            { cat: "MEN", name: "Men's Ministry", color: "#3b82f6" },
            { cat: "KIDS", name: "Kids Ministry", color: "#f97316" },
            { cat: "WORSHIP", name: "Worship Team", color: "#8b5cf6" },
            { cat: "MEDIA", name: "Media & Sound Team", color: "#10b981" },
            { cat: "PRAYER", name: "Prayer Intercessors", color: "#e5b454" },
          ].filter((p) => !groups.some((g) => g.category === p.cat));
          if (quickPresets.length === 0) return null;
          return (
            <div className="rounded-2xl border border-[#e5b454]/25 bg-[#141821] p-3.5 space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5b454]">
                Quick-Add Church Ministries (1 Tap)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickPresets.map((p) => (
                  <button
                    key={p.cat}
                    type="button"
                    onClick={() => openCreateModal(p.cat, p.name, p.color)}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454] hover:text-[#e5b454]"
                  >
                    <Plus className="h-3 w-3 text-[#e5b454]" />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

      {/* Color-Coded Group Cards */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#141821] p-6 text-center space-y-2.5">
            <p className="text-sm font-bold text-white">
              No{" "}
              {catFilter !== "ALL"
                ? LIFE_GROUP_CATEGORY_LABELS[catFilter] || catFilter
                : "groups"}{" "}
              created yet
            </p>
            <p className="text-xs text-slate-400">
              {canManage
                ? "Create this ministry now and assign its leader and members."
                : "Your Pastor or Leaders have not added a group under this ministry yet."}
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() =>
                  openCreateModal(
                    catFilter === "ALL" ? "LIFE_GROUP" : catFilter,
                    catFilter === "ALL"
                      ? ""
                      : LIFE_GROUP_CATEGORY_LABELS[catFilter] || ""
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-4 py-2 text-xs font-extrabold text-[#090b10]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create{" "}
                {catFilter === "ALL"
                  ? "Life Group / Ministry"
                  : LIFE_GROUP_CATEGORY_LABELS[catFilter] || catFilter}
              </button>
            )}
          </div>
        )}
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
                      <h3 className="truncate text-sm font-bold text-white">
                        {g.name}
                      </h3>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#e5b454]">
                        {LIFE_GROUP_CATEGORY_LABELS[g.category] || g.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      {g.memberIds.length} Member
                      {g.memberIds.length === 1 ? "" : "s"}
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

                  {/* Members List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Group Members ({g.memberIds.length})
                      </p>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setMemberSearch("");
                            setManageMembersGroupId(g.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#e5b454] hover:underline"
                        >
                          <Users className="h-3 w-3" />
                          + Add / Remove Members
                        </button>
                      )}
                    </div>
                    {g.memberNames.length === 0 ? (
                      <p className="text-[11px] italic text-slate-500">
                        No members added yet.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {g.memberIds.map((mid, idx) => {
                          const mName =
                            members.find((m) => m.id === mid)?.fullName ||
                            g.memberNames[idx] ||
                            "Member";
                          return (
                            <span
                              key={mid}
                              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-slate-200"
                            >
                              {mName}
                              {canManage && (
                                <button
                                  type="button"
                                  disabled={togglingKey === `${g.id}:${mid}`}
                                  onClick={() =>
                                    handleToggleMembership(g, mid, mName)
                                  }
                                  className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                                  title={`Remove ${mName}`}
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(g)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/10 px-3 py-2 text-xs font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Group
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMemberSearch("");
                            setManageMembersGroupId(g.id);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-extrabold text-sky-300 hover:bg-sky-500/25"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Manage Members
                        </button>
                      </>
                    )}

                    {currentMembershipId && (
                      <button
                        disabled={
                          togglingKey === `${g.id}:${currentMembershipId}`
                        }
                        onClick={() =>
                          handleToggleMembership(g, currentMembershipId)
                        }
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
                    )}

                    {currentMembershipId && onStartGroupVideoCall && (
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
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* MANAGE LIFE GROUP MEMBERS MODAL (Pastors & Leaders Add / Remove)  */}
      {/* ================================================================= */}
      {manageMembersGroup && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-3xl border border-white/10 bg-[#121620] p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold text-white">
                  Manage Members — {manageMembersGroup.name}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Tap + Add or Remove to choose who belongs to this Life Group (
                  {manageMembersGroup.memberIds.length} selected)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageMembersGroupId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search church members..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {approvedMembers
                .filter((m) => {
                  const q = memberSearch.toLowerCase().trim();
                  if (!q) return true;
                  return (
                    m.fullName.toLowerCase().includes(q) ||
                    (m.ministryTitle || "").toLowerCase().includes(q)
                  );
                })
                .map((m) => {
                  const inGroup = manageMembersGroup.memberIds.includes(m.id);
                  const busy =
                    togglingKey === `${manageMembersGroup.id}:${m.id}`;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${
                        inGroup
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-white/10 bg-[#0b0e15]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {m.fullName}
                        </p>
                        <p className="truncate text-[10px] text-slate-400">
                          {m.ministryTitle || ROLE_LABELS[m.role] || m.role} •{" "}
                          {STATUS_LABELS[m.memberStatus] || m.memberStatus} •
                          Level {m.discipleshipStage}/5
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleToggleMembership(
                            manageMembersGroup,
                            m.id,
                            m.fullName
                          )
                        }
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                          inGroup
                            ? "border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                            : "bg-[#e5b454] text-[#090b10] hover:brightness-110"
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : inGroup ? (
                          <>
                            <UserMinus className="h-3 w-3" />
                            Remove
                          </>
                        ) : (
                          <>
                            <Check className="h-3 w-3" />
                            Add
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
            </div>

            <button
              type="button"
              onClick={() => setManageMembersGroupId(null)}
              className="mt-3 w-full rounded-xl bg-[#e5b454] py-2.5 text-xs font-extrabold text-[#090b10]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CREATE OR EDIT LIFE GROUP / MINISTRY MODAL                        */}
      {/* ================================================================= */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121620] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingGroupId
                  ? "Edit Life Group or Ministry"
                  : "Create Life Group or Ministry"}
              </h3>
              <button
                onClick={() => setShowGroupModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveGroup} className="space-y-3">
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
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingGroupId ? "Save Changes" : "Create Group"}
                </button>
                {editingGroupId && (
                  <button
                    type="button"
                    disabled={deletingId === editingGroupId}
                    onClick={() => handleDeleteGroup(editingGroupId)}
                    className="inline-flex items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-rose-400 hover:bg-rose-500/20"
                    title="Delete Life Group"
                  >
                    {deletingId === editingGroupId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

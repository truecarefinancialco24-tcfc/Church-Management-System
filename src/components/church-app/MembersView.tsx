"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { DISCIPLESHIP_STAGES, ROLE_LABELS, STATUS_LABELS } from "@/lib/format";
import { compressImageFile } from "@/lib/image-compress";
import { LifeGroupItem, MemberItem } from "./types";

interface MembersViewProps {
  churchSlug: string;
  members: MemberItem[];
  groups: LifeGroupItem[];
  canManage: boolean;
  onMembersChange: (next: MemberItem[]) => void;
}

const AVATAR_COLORS = [
  "#e5b454",
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#f43f5e",
  "#f97316",
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export function MembersView({
  churchSlug,
  members,
  groups,
  canManage,
  onMembersChange,
}: MembersViewProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "LEADERS" | "NEW_BELIEVERS">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<"overview" | "discipleship" | "attendance">(
    "overview"
  );
  const [updatingStage, setUpdatingStage] = useState(false);

  // Add Member modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newStatus, setNewStatus] = useState("ACTIVE");
  const [newAgeGroup, setNewAgeGroup] = useState("ADULT");
  const [newMinistry, setNewMinistry] = useState("");
  const [newGroupId, setNewGroupId] = useState("");
  const [newAvatarUrl, setNewAvatarUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedMember = members.find((m) => m.id === selectedId) || null;

  const leaderCount = members.filter(
    (m) => m.role === "OWNER" || m.role === "ADMIN" || m.role === "LEADER" || m.memberStatus === "LEADER"
  ).length;
  const newBelieverCount = members.filter(
    (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
  ).length;

  const filtered = members.filter((m) => {
    if (filter === "LEADERS") {
      if (
        m.role !== "OWNER" &&
        m.role !== "ADMIN" &&
        m.role !== "LEADER" &&
        m.memberStatus !== "LEADER"
      ) {
        return false;
      }
    }
    if (filter === "NEW_BELIEVERS") {
      if (m.memberStatus !== "NEW_BELIEVER" && m.memberStatus !== "FIRST_TIMER") {
        return false;
      }
    }
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.ministryTeam && m.ministryTeam.toLowerCase().includes(q)) ||
      m.lifeGroups.some((g) => g.name.toLowerCase().includes(q))
    );
  });

  async function handleUpdateStage(member: MemberItem, stage: number) {
    if (!canManage) return;
    setUpdatingStage(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: member.id, discipleshipStage: stage }),
      });
      if (res.ok) {
        onMembersChange(
          members.map((m) =>
            m.id === member.id ? { ...m, discipleshipStage: stage } : m
          )
        );
      }
    } finally {
      setUpdatingStage(false);
    }
  }

  async function handleMemberPhotoUpdate(
    member: MemberItem,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !canManage) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 320,
        maxHeight: 320,
        quality: 0.82,
      });
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: member.id, avatarUrl: compressed }),
      });
      if (res.ok) {
        onMembersChange(
          members.map((m) =>
            m.id === member.id ? { ...m, avatarUrl: compressed } : m
          )
        );
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setSavingNew(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newName,
          email: newEmail,
          phone: newPhone || undefined,
          memberStatus: newStatus,
          ageGroup: newAgeGroup,
          ministryTeam: newMinistry || undefined,
          lifeGroupId: newGroupId || undefined,
          avatarUrl: newAvatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not add member.");
      } else {
        const m = data.member;
        const added: MemberItem = {
          id: m.id,
          userId: m.userId,
          fullName: m.user.fullName,
          email: m.user.email,
          phone: m.user.phone,
          avatarUrl: m.user.avatarUrl || newAvatarUrl,
          role: m.role,
          memberStatus: m.memberStatus,
          ageGroup: m.ageGroup,
          familyName: m.familyName,
          birthday: m.birthday,
          address: m.address,
          ministryTeam: m.ministryTeam,
          discipleshipStage: m.discipleshipStage,
          qrToken: m.qrToken,
          joinedAt: m.joinedAt,
          lifeGroups: (m.lifeGroupLinks || []).map(
            (l: { lifeGroup: { id: string; name: string; color: string; category: string } }) =>
              l.lifeGroup
          ),
          recentAttendance: [],
        };
        onMembersChange([...members, added]);
        setNewName("");
        setNewEmail("");
        setNewPhone("");
        setNewMinistry("");
        setNewGroupId("");
        setNewAvatarUrl(null);
        setShowAddModal(false);
      }
    } finally {
      setSavingNew(false);
    }
  }

  // =========================================================================
  // SCREEN 4: MEMBER PROFILE & DISCIPLESHIP JOURNEY
  // =========================================================================
  if (selectedMember) {
    const color =
      AVATAR_COLORS[selectedMember.fullName.length % AVATAR_COLORS.length];

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-[#e5b454]"
          >
            <ArrowLeft className="h-4 w-4" />
            Member Profile
          </button>
          <span className="rounded-full bg-[#e5b454]/15 px-3 py-1 text-[11px] font-bold text-[#e5b454]">
            {ROLE_LABELS[selectedMember.role] || selectedMember.role}
          </span>
        </div>

        {/* Profile Header Card */}
        <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {selectedMember.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedMember.avatarUrl}
                  alt={selectedMember.fullName}
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-[#e5b454]/70"
                />
              ) : (
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-full text-xl font-extrabold text-[#090b10] ring-2 ring-[#e5b454]/60"
                  style={{ backgroundColor: color }}
                >
                  {initials(selectedMember.fullName)}
                </div>
              )}
              {canManage && (
                <label
                  title="Upload member photo"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#e5b454] text-[#090b10] shadow-md hover:brightness-110"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleMemberPhotoUpdate(selectedMember, e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-extrabold text-white">
                {selectedMember.fullName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[#e5b454] px-2.5 py-0.5 text-[10px] font-extrabold text-[#090b10]">
                  {STATUS_LABELS[selectedMember.memberStatus] || selectedMember.memberStatus}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  {selectedMember.ageGroup}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
            {selectedMember.phone && (
              <p className="flex items-center gap-2.5">
                <Phone className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.phone}
              </p>
            )}
            <p className="flex items-center gap-2.5">
              <Mail className="h-3.5 w-3.5 text-[#e5b454]" />
              {selectedMember.email}
            </p>
            {selectedMember.birthday && (
              <p className="flex items-center gap-2.5">
                <Calendar className="h-3.5 w-3.5 text-[#e5b454]" />
                Birthday: {selectedMember.birthday}
              </p>
            )}
            {selectedMember.lifeGroups.length > 0 && (
              <p className="flex items-center gap-2.5">
                <Users className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.lifeGroups.map((g) => g.name).join(", ")}
              </p>
            )}
            {selectedMember.ministryTeam && (
              <p className="flex items-center gap-2.5">
                <Sparkles className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.ministryTeam}
              </p>
            )}
            {selectedMember.address && (
              <p className="flex items-center gap-2.5">
                <MapPin className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.address}
              </p>
            )}
          </div>
        </div>

        {/* Profile Sub-tabs */}
        <div className="grid grid-cols-3 gap-2">
          {(["overview", "discipleship", "attendance"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setProfileTab(t)}
              className={`rounded-xl py-2 text-xs font-bold capitalize transition ${
                profileTab === t
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#141821] text-slate-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Discipleship Journey Visual Track (Mockup Screen 4) */}
        {(profileTab === "overview" || profileTab === "discipleship") && (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Discipleship Journey</h3>
              {canManage && (
                <span className="text-[10px] font-semibold text-[#e5b454]">
                  {updatingStage ? "Saving..." : "Tap stage to update"}
                </span>
              )}
            </div>

            <div className="relative flex items-start justify-between gap-1">
              <div className="absolute left-4 right-4 top-3.5 h-0.5 bg-white/15" />
              {DISCIPLESHIP_STAGES.map((st) => {
                const completed = selectedMember.discipleshipStage > st.stage;
                const current = selectedMember.discipleshipStage === st.stage;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    disabled={!canManage || updatingStage}
                    onClick={() => handleUpdateStage(selectedMember, st.stage)}
                    className="relative z-10 flex flex-1 flex-col items-center text-center disabled:cursor-default"
                  >
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold transition ${
                        completed
                          ? "border-emerald-400 bg-emerald-500 text-[#090b10]"
                          : current
                            ? "border-[#e5b454] bg-[#e5b454] text-[#090b10] ring-4 ring-[#e5b454]/20"
                            : "border-white/25 bg-[#0b0e15] text-slate-400"
                      }`}
                    >
                      {completed ? <Check className="h-3.5 w-3.5" /> : st.stage}
                    </div>
                    <span
                      className={`mt-2 text-[10px] font-semibold leading-tight ${
                        current
                          ? "text-[#e5b454]"
                          : completed
                            ? "text-emerald-400"
                            : "text-slate-500"
                      }`}
                    >
                      {st.short}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Recent Activity / Attendance */}
        {(profileTab === "overview" || profileTab === "attendance") && (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Recent Activity</h3>
            <div className="space-y-2.5">
              {selectedMember.recentAttendance.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No attendance records logged yet.
                </p>
              ) : (
                selectedMember.recentAttendance.map((att, i) => (
                  <div
                    key={`${att.serviceDate}-${i}`}
                    className="flex items-center gap-3 rounded-xl border border-white/5 bg-[#0d1017] p-3"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <p className="text-xs font-bold text-white">
                        Attended {att.serviceType.replace("_", " ")} Service
                      </p>
                      <p className="text-[11px] text-slate-400">{att.serviceDate}</p>
                    </div>
                  </div>
                ))
              )}
              <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-[#0d1017] p-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#e5b454]" />
                <div>
                  <p className="text-xs font-bold text-white">
                    Current Stage:{" "}
                    {DISCIPLESHIP_STAGES.find(
                      (s) => s.stage === selectedMember.discipleshipStage
                    )?.title || "Discover Life"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Member QR Token: {selectedMember.qrToken}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 3: MEMBER LIST
  // =========================================================================
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold text-white">Members</h2>
        {canManage && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e5b454] text-[#090b10] shadow-md transition hover:brightness-110"
            title="Add Member"
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search members..."
          className="w-full rounded-2xl border border-white/10 bg-[#141821] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
        />
      </div>

      {/* Filter Pills: All | Leaders | New Believers */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setFilter("ALL")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
            filter === "ALL"
              ? "bg-[#e5b454] text-[#090b10]"
              : "border border-white/10 bg-[#141821] text-slate-300"
          }`}
        >
          All ({members.length})
        </button>
        <button
          onClick={() => setFilter("LEADERS")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
            filter === "LEADERS"
              ? "bg-[#e5b454] text-[#090b10]"
              : "border border-white/10 bg-[#141821] text-slate-300"
          }`}
        >
          Leaders ({leaderCount})
        </button>
        <button
          onClick={() => setFilter("NEW_BELIEVERS")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
            filter === "NEW_BELIEVERS"
              ? "bg-[#e5b454] text-[#090b10]"
              : "border border-white/10 bg-[#141821] text-slate-300"
          }`}
        >
          New Believers ({newBelieverCount})
        </button>
      </div>

      {/* Member Rows */}
      <div className="space-y-2.5">
        {filtered.map((m, idx) => (
          <button
            key={m.id}
            onClick={() => {
              setSelectedId(m.id);
              setProfileTab("overview");
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#141821] p-3.5 text-left transition hover:border-[#e5b454]/45"
          >
            <div className="flex items-center gap-3 min-w-0">
              {m.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.avatarUrl}
                  alt={m.fullName}
                  className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-white/20"
                />
              ) : (
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-[#090b10]"
                  style={{
                    backgroundColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
                  }}
                >
                  {initials(m.fullName)}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{m.fullName}</p>
                <p className="truncate text-xs text-slate-400">
                  {ROLE_LABELS[m.role] || m.role}
                  {m.lifeGroups[0] ? ` • ${m.lifeGroups[0].name}` : m.ministryTeam ? ` • ${m.ministryTeam}` : ""}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </button>
        ))}
      </div>

      {/* Add Member Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121620] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Add Church Member</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {errorMsg && (
              <p className="mb-3 rounded-xl bg-red-500/15 p-2.5 text-xs text-red-300">
                {errorMsg}
              </p>
            )}
            <form onSubmit={handleAddMember} className="space-y-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name *"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email Address *"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone Number"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="NEW_BELIEVER">New Believer</option>
                  <option value="LEADER">Leader</option>
                  <option value="IN_DISCIPLESHIP">In Discipleship</option>
                </select>
                <select
                  value={newAgeGroup}
                  onChange={(e) => setNewAgeGroup(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="ADULT">Adult</option>
                  <option value="YOUTH">Youth</option>
                  <option value="KIDS">Kids</option>
                </select>
              </div>
              <input
                type="text"
                value={newMinistry}
                onChange={(e) => setNewMinistry(e.target.value)}
                placeholder="Ministry Team (e.g., Worship Team)"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              {groups.length > 0 && (
                <select
                  value={newGroupId}
                  onChange={(e) => setNewGroupId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="">Assign to Life Group (Optional)</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="submit"
                disabled={savingNew}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {savingNew && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Member
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  AGE_GROUP_LABELS,
  DISCIPLESHIP_STAGES,
  formatDisplayEmail,
  MINISTRY_TITLES,
  ROLE_LABELS,
  STATUS_LABELS,
} from "@/lib/format";
import { compressImageFile } from "@/lib/image-compress";
import { LifeGroupItem, MemberItem } from "./types";

interface MembersViewProps {
  churchSlug: string;
  members: MemberItem[];
  groups: LifeGroupItem[];
  currentMembershipId?: string | null;
  currentRole?: string | null;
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

/** Recursively collects all direct & indirect downline member IDs under a leader */
function collectDownlineIds(
  leaderId: string,
  allMembers: MemberItem[]
): Set<string> {
  const result = new Set<string>();
  const queue = [leaderId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const m of allMembers) {
      if (m.invitedByMembershipId === curr && !result.has(m.id)) {
        result.add(m.id);
        queue.push(m.id);
      }
    }
  }
  return result;
}

export function MembersView({
  churchSlug,
  members,
  groups,
  currentMembershipId = null,
  currentRole = null,
  canManage,
  onMembersChange,
}: MembersViewProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "ALL" | "DOWNLINE" | "LEADERS" | "NEW_BELIEVERS"
  >("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<
    "overview" | "discipleship" | "downline" | "attendance"
  >("overview");
  const [updatingStage, setUpdatingStage] = useState(false);

  // Add Member modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newBirthday, setNewBirthday] = useState("");
  const [newRole, setNewRole] = useState<"MEMBER" | "LEADER" | "TREASURER" | "ADMIN">(
    "MEMBER"
  );
  const [newMinistryTitle, setNewMinistryTitle] = useState<string>("Member");
  const [newStatus, setNewStatus] = useState("ACTIVE");
  const [newAgeGroup, setNewAgeGroup] = useState("ADULT");
  const [newMinistry, setNewMinistry] = useState("");
  const [newGroupId, setNewGroupId] = useState("");
  const [newInvitedById, setNewInvitedById] = useState(currentMembershipId || "");
  const [newStage, setNewStage] = useState(1);
  const [newAvatarUrl, setNewAvatarUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit Member & Transfer Leader modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editBirthday, setEditBirthday] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editMinistryTitle, setEditMinistryTitle] = useState("Member");
  const [editStatus, setEditStatus] = useState("ACTIVE");
  const [editAgeGroup, setEditAgeGroup] = useState("ADULT");
  const [editMinistryTeam, setEditMinistryTeam] = useState("");
  const [editGroupId, setEditGroupId] = useState("");
  const [editInvitedById, setEditInvitedById] = useState("");
  const [editRole, setEditRole] = useState<string>("MEMBER");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editNotice, setEditNotice] = useState<string | null>(null);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const selectedMember = selectedId ? memberById.get(selectedId) || null : null;

  const canAssignHighRoles = currentRole === "OWNER" || currentRole === "ADMIN";
  const isOwner = currentRole === "OWNER";

  const leaderList = members.filter(
    (m) =>
      m.role === "OWNER" ||
      m.role === "ADMIN" ||
      m.role === "LEADER" ||
      m.memberStatus === "LEADER" ||
      (m.ministryTitle || "").toLowerCase().includes("pastor") ||
      (m.ministryTitle || "").toLowerCase().includes("leader")
  );
  const newBelieverCount = members.filter(
    (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
  ).length;

  const myDownlineSet = currentMembershipId
    ? collectDownlineIds(currentMembershipId, members)
    : new Set<string>();

  const filtered = members.filter((m) => {
    if (filter === "DOWNLINE" && !myDownlineSet.has(m.id)) {
      return false;
    }
    if (filter === "LEADERS") {
      if (!leaderList.some((l) => l.id === m.id)) return false;
    }
    if (filter === "NEW_BELIEVERS") {
      if (m.memberStatus !== "NEW_BELIEVER" && m.memberStatus !== "FIRST_TIMER") {
        return false;
      }
    }
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const inviterName = m.invitedByMembershipId
      ? memberById.get(m.invitedByMembershipId)?.fullName || ""
      : "";
    return (
      m.fullName.toLowerCase().includes(q) ||
      formatDisplayEmail(m.email).toLowerCase().includes(q) ||
      (m.phone || "").toLowerCase().includes(q) ||
      (m.ministryTitle || "").toLowerCase().includes(q) ||
      (m.ministryTeam || "").toLowerCase().includes(q) ||
      inviterName.toLowerCase().includes(q) ||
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

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 280,
        maxHeight: 280,
        quality: 0.8,
      });
      setNewAvatarUrl(compressed);
    } catch {
      setErrorMsg("Could not process photo. Please choose a JPG or PNG image.");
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
          email: newEmail.trim() || undefined,
          phone: newPhone.trim() || undefined,
          birthday: newBirthday.trim() || undefined,
          role: canAssignHighRoles ? newRole : "MEMBER",
          ministryTitle: newMinistryTitle || undefined,
          memberStatus: newStatus,
          ageGroup: newAgeGroup,
          ministryTeam: newMinistry.trim() || undefined,
          lifeGroupId: newGroupId || undefined,
          invitedByMembershipId: newInvitedById || currentMembershipId || null,
          discipleshipStage: newStage,
          avatarUrl: newAvatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not add member.");
      } else if (data.member) {
        const m = data.member;
        onMembersChange([
          ...members,
          {
            id: m.id,
            userId: m.user.id,
            fullName: m.user.fullName,
            email: m.user.email,
            phone: m.user.phone,
            avatarUrl: m.user.avatarUrl || null,
            role: m.role,
            ministryTitle: m.ministryTitle || null,
            memberStatus: m.memberStatus,
            ageGroup: m.ageGroup,
            familyName: m.familyName,
            birthday: m.birthday,
            address: m.address,
            ministryTeam: m.ministryTeam,
            discipleshipStage: m.discipleshipStage,
            invitedByMembershipId: m.invitedByMembershipId || null,
            qrToken: m.qrToken,
            joinedAt: m.joinedAt,
            lifeGroups: (m.lifeGroupLinks || []).map(
              (l: { lifeGroup: { id: string; name: string; color: string; category: string } }) =>
                l.lifeGroup
            ),
            recentAttendance: [],
          },
        ]);
        setNewName("");
        setNewEmail("");
        setNewPhone("");
        setNewBirthday("");
        setNewMinistry("");
        setNewMinistryTitle("Member");
        setNewRole("MEMBER");
        setNewStatus("ACTIVE");
        setNewAgeGroup("ADULT");
        setNewStage(1);
        setNewGroupId("");
        setNewAvatarUrl(null);
        setShowAddModal(false);
      }
    } finally {
      setSavingNew(false);
    }
  }

  function openEditModal(member: MemberItem) {
    setEditName(member.fullName);
    setEditPhone(member.phone || "");
    setEditBirthday(member.birthday || "");
    setEditAddress(member.address || "");
    setEditMinistryTitle(member.ministryTitle || "Member");
    setEditStatus(member.memberStatus || "ACTIVE");
    setEditAgeGroup(member.ageGroup || "ADULT");
    setEditMinistryTeam(member.ministryTeam || "");
    setEditGroupId(member.lifeGroups[0]?.id || "");
    setEditInvitedById(member.invitedByMembershipId || "");
    setEditRole(member.role);
    setEditError(null);
    setShowEditModal(true);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const payload: Record<string, unknown> = {
        membershipId: selectedMember.id,
        fullName: editName.trim(),
        phone: editPhone.trim() || null,
        birthday: editBirthday.trim() || null,
        address: editAddress.trim() || null,
        ministryTitle: editMinistryTitle || null,
        memberStatus: editStatus,
        ageGroup: editAgeGroup,
        ministryTeam: editMinistryTeam.trim() || null,
        lifeGroupId: editGroupId || null,
        invitedByMembershipId: editInvitedById || null,
      };
      if (canAssignHighRoles && editRole !== selectedMember.role) {
        payload.role = editRole;
      }

      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Could not update member profile.");
      } else if (data.member) {
        const m = data.member;
        onMembersChange(
          members.map((item) =>
            item.id === selectedMember.id
              ? {
                  ...item,
                  fullName: m.user.fullName,
                  phone: m.user.phone,
                  avatarUrl: m.user.avatarUrl || item.avatarUrl,
                  role: m.role,
                  ministryTitle: m.ministryTitle || null,
                  memberStatus: m.memberStatus,
                  ageGroup: m.ageGroup,
                  birthday: m.birthday || null,
                  address: m.address || null,
                  ministryTeam: m.ministryTeam || null,
                  invitedByMembershipId: m.invitedByMembershipId || null,
                  lifeGroups: (m.lifeGroupLinks || []).map(
                    (l: {
                      lifeGroup: {
                        id: string;
                        name: string;
                        color: string;
                        category: string;
                      };
                    }) => l.lifeGroup
                  ),
                }
              : item
          )
        );
        setShowEditModal(false);
        setEditNotice("Member profile & leader assignment updated!");
        setTimeout(() => setEditNotice(null), 3500);
      }
    } finally {
      setSavingEdit(false);
    }
  }

  // =========================================================================
  // MEMBER PROFILE SCREEN (with Discipleship Journey & Downline Tree)
  // =========================================================================
  if (selectedMember) {
    const color =
      AVATAR_COLORS[selectedMember.fullName.length % AVATAR_COLORS.length];
    const displayEmail = formatDisplayEmail(selectedMember.email);
    const inviter = selectedMember.invitedByMembershipId
      ? memberById.get(selectedMember.invitedByMembershipId)
      : null;
    const directInvites = members.filter(
      (m) => m.invitedByMembershipId === selectedMember.id
    );
    const totalDownlineIds = collectDownlineIds(selectedMember.id, members);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-white hover:text-[#e5b454]"
          >
            <ArrowLeft className="h-4 w-4 text-[#e5b454]" />
            Member Profile
          </button>
          <div className="flex items-center gap-2">
            {canManage && (
              <button
                onClick={() => openEditModal(selectedMember)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-1.5 text-[11px] font-extrabold text-[#090b10] hover:brightness-110"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit / Transfer
              </button>
            )}
            <span className="rounded-full bg-[#e5b454]/15 px-3 py-1 text-[11px] font-bold text-[#e5b454]">
              {selectedMember.ministryTitle ||
                ROLE_LABELS[selectedMember.role] ||
                selectedMember.role}
            </span>
          </div>
        </div>

        {editNotice && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300">
            {editNotice}
          </div>
        )}

        {/* Avatar & Summary */}
        <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
          <div className="flex items-center gap-4">
            {selectedMember.avatarUrl ? (
              <img
                src={selectedMember.avatarUrl}
                alt={selectedMember.fullName}
                className="h-16 w-16 shrink-0 rounded-full border-2 border-[#e5b454]/50 object-cover shadow-lg"
              />
            ) : (
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-xl font-extrabold text-[#090b10] shadow-lg"
                style={{ backgroundColor: color }}
              >
                {initials(selectedMember.fullName)}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-lg font-extrabold text-white">
                {selectedMember.fullName}
              </h3>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-[#e5b454] px-2.5 py-0.5 text-[10px] font-extrabold text-[#090b10]">
                  {selectedMember.ministryTitle ||
                    ROLE_LABELS[selectedMember.role] ||
                    selectedMember.role}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
                  {STATUS_LABELS[selectedMember.memberStatus] ||
                    selectedMember.memberStatus}
                </span>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                  {AGE_GROUP_LABELS[selectedMember.ageGroup] || selectedMember.ageGroup}
                </span>
                <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold text-purple-300">
                  Level {selectedMember.discipleshipStage}/5
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
            {selectedMember.phone && (
              <p className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.phone}
              </p>
            )}
            {displayEmail && (
              <p className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[#e5b454]" />
                {displayEmail}
              </p>
            )}
            {inviter && (
              <p className="flex items-center gap-2">
                <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
                Invited / Under Leader:{" "}
                <button
                  onClick={() => setSelectedId(inviter.id)}
                  className="font-bold text-emerald-300 hover:underline"
                >
                  {inviter.fullName}
                </button>
              </p>
            )}
            {selectedMember.lifeGroups.length > 0 && (
              <p className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.lifeGroups.map((g) => g.name).join(", ")}
              </p>
            )}
            {selectedMember.ministryTeam && (
              <p className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#e5b454]" />
                Ministry Team: {selectedMember.ministryTeam}
              </p>
            )}
            {selectedMember.birthday && (
              <p className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[#e5b454]" />
                Birthday: {selectedMember.birthday}
              </p>
            )}
            {selectedMember.address && (
              <p className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-[#e5b454]" />
                {selectedMember.address}
              </p>
            )}
          </div>
        </div>

        {/* Profile Sub-tabs */}
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-1 text-[11px] font-bold">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "discipleship", label: "Level" },
              { id: "downline", label: `Downline (${totalDownlineIds.size})` },
              { id: "attendance", label: "Attend" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setProfileTab(t.id)}
              className={`rounded-xl py-2 transition ${
                profileTab === t.id
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Discipleship Journey 5-Stage Tracker */}
        {(profileTab === "overview" || profileTab === "discipleship") && (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                Discipleship Journey (Indicator Level)
              </h4>
              {canManage && (
                <span className="text-[10px] text-[#e5b454]">
                  Tap stage to update
                </span>
              )}
            </div>

            <div className="relative flex items-start justify-between gap-1">
              <div className="pointer-events-none absolute left-4 right-4 top-3.5 h-0.5 bg-white/10" />
              <div
                className="pointer-events-none absolute left-4 top-3.5 h-0.5 bg-[#e5b454] transition-all"
                style={{
                  width: `${((selectedMember.discipleshipStage - 1) / 4) * 86}%`,
                }}
              />
              {DISCIPLESHIP_STAGES.map((st) => {
                const done = selectedMember.discipleshipStage >= st.stage;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    disabled={!canManage || updatingStage}
                    onClick={() => handleUpdateStage(selectedMember, st.stage)}
                    className="relative z-10 flex flex-1 flex-col items-center text-center"
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-extrabold transition ${
                        done
                          ? "border-[#e5b454] bg-[#e5b454] text-[#090b10]"
                          : "border-white/25 bg-[#090b10] text-slate-400"
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : st.stage}
                    </span>
                    <span
                      className={`mt-1.5 text-[10px] font-semibold leading-tight ${
                        done ? "text-[#e5b454]" : "text-slate-500"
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

        {/* Invites & Downline Tree */}
        {(profileTab === "overview" || profileTab === "downline") && (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-2 text-sm font-bold text-white">
                <GitBranch className="h-4 w-4 text-emerald-400" />
                Invites &amp; Downline ({directInvites.length} direct • {totalDownlineIds.size} total)
              </h4>
            </div>
            {directInvites.length === 0 ? (
              <p className="text-xs text-slate-400">
                No direct invites recorded under {selectedMember.fullName} yet.
              </p>
            ) : (
              <div className="space-y-2">
                {directInvites.map((child) => {
                  const subCount = collectDownlineIds(child.id, members).size;
                  return (
                    <button
                      key={child.id}
                      onClick={() => setSelectedId(child.id)}
                      className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-left hover:border-[#e5b454]/40"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">{child.fullName}</p>
                        <p className="text-[10px] text-slate-400">
                          {child.ministryTitle || ROLE_LABELS[child.role] || child.role} •{" "}
                          {STATUS_LABELS[child.memberStatus] || child.memberStatus} • Level{" "}
                          {child.discipleshipStage}/5
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {subCount > 0 ? `+${subCount} downline` : "Direct invite"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Recent Activity & Attendance */}
        {(profileTab === "overview" || profileTab === "attendance") && (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-3">
            <h4 className="text-sm font-bold text-white">Recent Activity</h4>
            {selectedMember.recentAttendance.length === 0 ? (
              <p className="text-xs text-slate-400">No attendance logged yet.</p>
            ) : (
              selectedMember.recentAttendance.map((att, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 rounded-2xl bg-[#0b0e15] px-3.5 py-2.5 text-xs"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-semibold text-white">
                      Attended {att.serviceType.replace("_", " ")} Service
                    </p>
                    <p className="text-[11px] text-slate-400">{att.serviceDate}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Edit Member Profile & Transfer Leader Modal */}
        {showEditModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-white">
                  Edit Profile &amp; Transfer Leader
                </h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {editError && (
                <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {editError}
                </div>
              )}

              <form onSubmit={handleSaveEdit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="09XX-XXX-XXXX"
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Birthday (for Alerts)
                    </label>
                    <input
                      type="date"
                      value={editBirthday}
                      onChange={(e) => setEditBirthday(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Home Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    placeholder="Barangay / City"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Ministry Position
                    </label>
                    <select
                      value={editMinistryTitle}
                      onChange={(e) => setEditMinistryTitle(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      {MINISTRY_TITLES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Age Group
                    </label>
                    <select
                      value={editAgeGroup}
                      onChange={(e) => setEditAgeGroup(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      <option value="ADULT">Adult</option>
                      <option value="YOUNG_PRO">Young Professional</option>
                      <option value="YOUTH">Youth</option>
                      <option value="KIDS">Kids</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Member Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="NEW_BELIEVER">New Believer</option>
                      <option value="FIRST_TIMER">First Timer</option>
                      <option value="IN_DISCIPLESHIP">In Discipleship</option>
                      <option value="LEADER">Leader</option>
                      <option value="WORKER">Worker</option>
                      <option value="VOLUNTEER">Volunteer</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Ministry Team
                    </label>
                    <input
                      type="text"
                      value={editMinistryTeam}
                      onChange={(e) => setEditMinistryTeam(e.target.value)}
                      placeholder="e.g., Worship, Media"
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                    />
                  </div>
                </div>

                {/* Transfer Leader / Discipler */}
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-2.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Transfer Life Group / Under Leader
                  </p>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Assigned Leader / Discipler (Downline)
                    </label>
                    <select
                      value={editInvitedById}
                      onChange={(e) => setEditInvitedById(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Direct Church Member (No specific leader)</option>
                      {members
                        .filter((m) => m.id !== selectedMember.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName} ({m.ministryTitle || ROLE_LABELS[m.role] || m.role})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Primary Life Group
                    </label>
                    <select
                      value={editGroupId}
                      onChange={(e) => setEditGroupId(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Not assigned to a Life Group</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* System Access Role (Owner/Admin only) */}
                {canAssignHighRoles && selectedMember.role !== "OWNER" && (
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      App Access Permission
                    </label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      <option value="MEMBER">Member (Standard Access)</option>
                      <option value="LEADER">Leader (Downline &amp; Groups — No Finances)</option>
                      {isOwner && (
                        <option value="TREASURER">Finance Team (Treasury &amp; Reports)</option>
                      )}
                      <option value="ADMIN">Church Admin (Full Management)</option>
                    </select>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
                >
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Profile Changes
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MEMBER LIST SCREEN
  // =========================================================================
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold text-white">Members</h2>
        {canManage && (
          <button
            onClick={() => {
              setNewInvitedById(currentMembershipId || "");
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#e5b454] px-3.5 py-2 text-xs font-extrabold text-[#090b10] shadow-md transition hover:brightness-110"
            title="Add Church Member"
          >
            <Plus className="h-4 w-4" />
            Add Member
          </button>
        )}
      </div>

      {/* Search Box */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, role, leader, or life group..."
          className="w-full rounded-2xl border border-white/10 bg-[#141821] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
        />
      </div>

      {/* Filter Pills including My Invites / Downline */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "ALL", label: `All (${members.length})` },
            ...(currentMembershipId
              ? [{ id: "DOWNLINE" as const, label: `My Downline (${myDownlineSet.size})` }]
              : []),
            { id: "LEADERS", label: `Pastors & Leaders (${leaderList.length})` },
            { id: "NEW_BELIEVERS", label: `New Believers (${newBelieverCount})` },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilter(pill.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              filter === pill.id
                ? "bg-[#e5b454] text-[#090b10]"
                : "border border-white/10 bg-[#141821] text-slate-300 hover:border-white/25"
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Member Rows */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#141821] p-8 text-center text-xs text-slate-400">
            {filter === "DOWNLINE"
              ? "No invites under your downline yet. Tap Add Member above or share your Leader Invite QR!"
              : "No members match your filter."}
          </div>
        ) : (
          filtered.map((m) => {
            const color = AVATAR_COLORS[m.fullName.length % AVATAR_COLORS.length];
            const inviter = m.invitedByMembershipId
              ? memberById.get(m.invitedByMembershipId)
              : null;
            const titleLabel =
              m.ministryTitle || ROLE_LABELS[m.role] || m.role;
            const isNewBeliever =
              m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER";

            return (
              <button
                key={m.id}
                onClick={() => {
                  setSelectedId(m.id);
                  setProfileTab("overview");
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#141821] p-3.5 text-left transition hover:border-[#e5b454]/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {m.avatarUrl ? (
                    <img
                      src={m.avatarUrl}
                      alt={m.fullName}
                      className="h-11 w-11 shrink-0 rounded-full border border-white/20 object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-[#090b10]"
                      style={{ backgroundColor: color }}
                    >
                      {initials(m.fullName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-white">
                        {m.fullName}
                      </p>
                      <span className="rounded-full bg-[#e5b454]/15 px-2 py-0.5 text-[9px] font-extrabold text-[#e5b454]">
                        {titleLabel}
                      </span>
                      {isNewBeliever && (
                        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[9px] font-extrabold text-rose-300">
                          New Believer
                        </span>
                      )}
                      <span className="rounded-full bg-purple-500/15 px-1.5 py-0.5 text-[9px] font-bold text-purple-300">
                        Lv {m.discipleshipStage}/5
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {AGE_GROUP_LABELS[m.ageGroup] || m.ageGroup}
                      {m.lifeGroups[0] ? ` • ${m.lifeGroups[0].name}` : ""}
                      {inviter ? ` • Under ${inviter.fullName}` : ""}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
              </button>
            );
          })
        )}
      </div>

      {/* Add Member Modal (Expanded Ministries, Optional Email, Age Groups, Invited-By Leader) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6">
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
              <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddMember} className="space-y-3">
              {/* Optional Member Photo Upload */}
              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0b0e15] p-3">
                {newAvatarUrl ? (
                  <img
                    src={newAvatarUrl}
                    alt="Member preview"
                    className="h-12 w-12 rounded-full border border-[#e5b454]/50 object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-slate-400">
                    <Camera className="h-5 w-5" />
                  </div>
                )}
                <div className="flex-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#141821] px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]/50">
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e5b454]" />
                    ) : (
                      <Camera className="h-3.5 w-3.5 text-[#e5b454]" />
                    )}
                    {newAvatarUrl ? "Change Photo" : "Upload Photo (Optional)"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name *"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email (Optional)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone Number (Optional)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Birthday (Optional — enables Birthday Alerts)
                </label>
                <input
                  type="date"
                  value={newBirthday}
                  onChange={(e) => setNewBirthday(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              {/* Ministry Title & Age Group */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Ministry Position
                  </label>
                  <select
                    value={newMinistryTitle}
                    onChange={(e) => setNewMinistryTitle(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                  >
                    {MINISTRY_TITLES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Age Group
                  </label>
                  <select
                    value={newAgeGroup}
                    onChange={(e) => setNewAgeGroup(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                  >
                    <option value="ADULT">Adult</option>
                    <option value="YOUNG_PRO">Young Professional</option>
                    <option value="YOUTH">Youth</option>
                    <option value="KIDS">Kids</option>
                  </select>
                </div>
              </div>

              {/* Status & Spiritual Level */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Member Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="NEW_BELIEVER">New Believer</option>
                    <option value="FIRST_TIMER">First Timer</option>
                    <option value="IN_DISCIPLESHIP">In Discipleship</option>
                    <option value="LEADER">Leader</option>
                    <option value="WORKER">Worker</option>
                    <option value="VOLUNTEER">Volunteer</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Discipleship Level
                  </label>
                  <select
                    value={newStage}
                    onChange={(e) => setNewStage(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                  >
                    {DISCIPLESHIP_STAGES.map((st) => (
                      <option key={st.stage} value={st.stage}>
                        Lv {st.stage}: {st.short}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* System Role (Senior Pastor / Admin only) */}
              {canAssignHighRoles && (
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    App Access Permission
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) =>
                      setNewRole(
                        e.target.value as "MEMBER" | "LEADER" | "TREASURER" | "ADMIN"
                      )
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                  >
                    <option value="MEMBER">Member (Standard Access)</option>
                    <option value="LEADER">Leader (Downline, Attendance &amp; Groups — No Finances)</option>
                    {isOwner && (
                      <option value="TREASURER">Finance Team (Treasury &amp; Reports Access)</option>
                    )}
                    <option value="ADMIN">Church Admin (Full Management)</option>
                  </select>
                </div>
              )}

              {/* Invited By / Under Life Group Leader */}
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Invited By / Under Leader (Downline)
                </label>
                <select
                  value={newInvitedById}
                  onChange={(e) => setNewInvitedById(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                >
                  <option value="">Direct Church Member (No specific inviter)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.ministryTitle || ROLE_LABELS[m.role] || m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={newGroupId}
                  onChange={(e) => setNewGroupId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                >
                  <option value="">Assign Life Group...</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={newMinistry}
                  onChange={(e) => setNewMinistry(e.target.value)}
                  placeholder="Ministry Team (e.g., Worship)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <button
                type="submit"
                disabled={savingNew}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {savingNew && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Member
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

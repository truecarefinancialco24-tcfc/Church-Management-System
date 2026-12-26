"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  GitBranch,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  AGE_GROUP_LABELS,
  DISCIPLESHIP_STAGES,
  formatDate,
  formatDateTime,
  formatDisplayEmail,
  MINISTRY_TITLES,
  ROLE_LABELS,
  STATUS_LABELS,
} from "@/lib/format";
import { compressImageFile } from "@/lib/image-compress";
import { REACTION_META, REACTION_TYPES } from "@/lib/post-utils";
import { PhotoLightbox } from "./PhotoLightbox";
import {
  ChurchPostItem,
  LifeGroupItem,
  MemberItem,
  MemberWarningItem,
} from "./types";

interface MembersViewProps {
  churchSlug: string;
  members: MemberItem[];
  groups: LifeGroupItem[];
  warnings: MemberWarningItem[];
  posts: ChurchPostItem[];
  currentMembershipId?: string | null;
  currentRole?: string | null;
  canManage: boolean;
  initialFilter?: "ALL" | "PENDING";
  initialSelectedUserId?: string | null;
  onClearInitialSelectedUser?: () => void;
  onMembersChange: (next: MemberItem[]) => void;
  onWarningsChange: (next: MemberWarningItem[]) => void;
  onStartDirectMessage: (targetUserId: string) => void;
  onOwnMediaUpdated?: (media: {
    avatarUrl?: string | null;
    coverUrl?: string | null;
    fullName?: string;
  }) => void;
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
  warnings,
  posts,
  currentMembershipId = null,
  currentRole = null,
  canManage,
  initialFilter = "ALL",
  initialSelectedUserId = null,
  onClearInitialSelectedUser,
  onMembersChange,
  onWarningsChange,
  onStartDirectMessage,
  onOwnMediaUpdated,
}: MembersViewProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    | "ALL"
    | "PENDING"
    | "DISCIPLESHIP"
    | "FOLLOW_UP"
    | "DOWNLINE"
    | "LEADERS"
    | "NEW_BELIEVERS"
  >(initialFilter);
  const [healthFilter, setHealthFilter] = useState<
    "ALL" | "GROWING" | "STAGNANT" | "STOPPED"
  >("ALL");
  const [updatingHealthId, setUpdatingHealthId] = useState<string | null>(null);
  const [discNotesDraft, setDiscNotesDraft] = useState("");
  const [savingDiscNotes, setSavingDiscNotes] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<
    "overview" | "posts" | "discipleship" | "downline" | "attendance"
  >("overview");
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
    caption?: string;
  } | null>(null);

  useEffect(() => {
    if (initialFilter === "PENDING") {
      setFilter("PENDING");
      setSelectedId(null);
    }
  }, [initialFilter]);

  useEffect(() => {
    if (initialSelectedUserId) {
      const target = members.find((m) => m.userId === initialSelectedUserId);
      if (target) {
        setSelectedId(target.id);
        setProfileTab("overview");
      }
      onClearInitialSelectedUser?.();
    }
  }, [initialSelectedUserId, members, onClearInitialSelectedUser]);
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

  // Pastor Approval & Role Designation modal state
  const [approveTarget, setApproveTarget] = useState<MemberItem | null>(null);
  const [approveRole, setApproveRole] = useState<string>("MEMBER");
  const [approveMinistryTitle, setApproveMinistryTitle] = useState<string>("Member");
  const [approveStatus, setApproveStatus] = useState<string>("ACTIVE");
  const [approveLeaderId, setApproveLeaderId] = useState<string>("");
  const [approveGroupId, setApproveGroupId] = useState<string>("");
  const [approving, setApproving] = useState(false);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [uploadingProfileMedia, setUploadingProfileMedia] = useState<
    "avatar" | "cover" | null
  >(null);

  // Self-Edit Personal Profile modal (ONLY for the member viewing their OWN profile)
  const [showSelfEditModal, setShowSelfEditModal] = useState(false);
  const [savingSelfEdit, setSavingSelfEdit] = useState(false);

  // Pastor Warning modal state
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warnCategory, setWarnCategory] = useState<
    "CONDUCT" | "PROFANITY" | "INAPPROPRIATE_MEDIA" | "SPAM" | "OTHER"
  >("CONDUCT");
  const [warnReason, setWarnReason] = useState("");
  const [issuingWarning, setIssuingWarning] = useState(false);
  const [warnError, setWarnError] = useState<string | null>(null);

  // Pastor 1-time 6-Digit Password Recovery Code modal (for phone-only / locked-out members)
  const [issuingRecovery, setIssuingRecovery] = useState(false);
  const [recoveryInfo, setRecoveryInfo] = useState<{
    code: string;
    memberName: string;
    loginHint: string;
    recoveryUrl?: string;
    expiresMinutes: number;
  } | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  // Pastoral Follow-Up & Journey Care modal state
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [fuStatus, setFuStatus] = useState<"PENDING" | "CONTACTED" | "FOLLOWED_UP">(
    "FOLLOWED_UP"
  );
  const [fuNotes, setFuNotes] = useState("");
  const [fuStage, setFuStage] = useState(1);
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const selectedMember = selectedId ? memberById.get(selectedId) || null : null;

  const canAssignHighRoles = currentRole === "OWNER" || currentRole === "ADMIN";
  const isOwner = currentRole === "OWNER";

  const pendingMembers = members.filter(
    (m) => m.memberStatus === "PENDING_APPROVAL"
  );
  const approvedMembers = members.filter(
    (m) => m.memberStatus !== "PENDING_APPROVAL"
  );

  const leaderList = approvedMembers.filter(
    (m) =>
      m.role === "OWNER" ||
      m.role === "ADMIN" ||
      m.role === "LEADER" ||
      m.memberStatus === "LEADER" ||
      (m.ministryTitle || "").toLowerCase().includes("pastor") ||
      (m.ministryTitle || "").toLowerCase().includes("leader")
  );
  const newBelieverCount = approvedMembers.filter(
    (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
  ).length;

  // Members who joined within last 60 days OR are New Believers / First Timers / In Discipleship
  const isFollowUpTarget = (m: MemberItem) => {
    if (m.role === "OWNER") return false;
    const joinedAgeDays =
      (Date.now() - new Date(m.joinedAt).getTime()) / (1000 * 60 * 60 * 24);
    return (
      m.memberStatus === "NEW_BELIEVER" ||
      m.memberStatus === "FIRST_TIMER" ||
      m.memberStatus === "IN_DISCIPLESHIP" ||
      joinedAgeDays <= 60 ||
      m.followUpStatus !== "FOLLOWED_UP"
    );
  };
  const needsFollowUpCount = approvedMembers.filter(
    (m) => isFollowUpTarget(m) && m.followUpStatus !== "FOLLOWED_UP"
  ).length;

  const myDownlineSet = currentMembershipId
    ? collectDownlineIds(currentMembershipId, approvedMembers)
    : new Set<string>();

  const baseList = filter === "PENDING" ? pendingMembers : approvedMembers;

  const filtered = baseList.filter((m) => {
    if (filter === "DISCIPLESHIP") {
      if (healthFilter !== "ALL" && (m.discipleshipHealth || "GROWING") !== healthFilter) {
        return false;
      }
    }
    if (filter === "FOLLOW_UP" && !isFollowUpTarget(m)) {
      return false;
    }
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

  async function handleUpdateDiscipleshipHealth(
    member: MemberItem,
    nextHealth: "GROWING" | "STAGNANT" | "STOPPED",
    notes?: string
  ) {
    if (!canManage) return;
    setUpdatingHealthId(member.id);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: member.id,
          discipleshipHealth: nextHealth,
          ...(notes !== undefined ? { discipleshipNotes: notes.trim() || null } : {}),
        }),
      });
      if (res.ok) {
        onMembersChange(
          members.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  discipleshipHealth: nextHealth,
                  ...(notes !== undefined
                    ? { discipleshipNotes: notes.trim() || null }
                    : {}),
                }
              : m
          )
        );
      }
    } finally {
      setUpdatingHealthId(null);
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
            coverUrl: m.user.coverUrl || null,
            role: m.role,
            ministryTitle: m.ministryTitle || null,
            memberStatus: m.memberStatus,
            ageGroup: m.ageGroup,
            familyName: m.familyName,
            birthday: m.birthday,
            address: m.address,
            ministryTeam: m.ministryTeam,
            discipleshipStage: m.discipleshipStage,
            discipleshipHealth: m.discipleshipHealth || "GROWING",
            discipleshipNotes: m.discipleshipNotes || null,
            followUpStatus: m.followUpStatus || "PENDING",
            lastFollowedUpAt: m.lastFollowedUpAt || null,
            followedUpByName: m.followedUpByName || null,
            followUpNotes: m.followUpNotes || null,
            canTrackAttendance: Boolean(m.canTrackAttendance),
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

  async function handleSaveSelfProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember || selectedMember.id !== currentMembershipId) return;
    setSavingSelfEdit(true);
    setEditError(null);
    try {
      const res = await fetch("/api/auth/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editName.trim(),
          phone: editPhone.trim() || null,
          birthday: editBirthday.trim() || null,
          address: editAddress.trim() || null,
          churchSlug,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Could not update your profile.");
      } else {
        onMembersChange(
          members.map((m) =>
            m.id === selectedMember.id
              ? {
                  ...m,
                  fullName: data.user?.fullName || editName.trim(),
                  phone:
                    data.user?.phone !== undefined
                      ? data.user.phone
                      : editPhone.trim() || null,
                  birthday: editBirthday.trim() || null,
                  address: editAddress.trim() || null,
                }
              : m
          )
        );
        onOwnMediaUpdated?.({
          fullName: data.user?.fullName || editName.trim(),
        });
        setShowSelfEditModal(false);
        setEditNotice("Your personal profile was updated!");
        setTimeout(() => setEditNotice(null), 3500);
      }
    } finally {
      setSavingSelfEdit(false);
    }
  }

  async function handleIssueWarning(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember) return;
    setIssuingWarning(true);
    setWarnError(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/warnings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: selectedMember.id,
          category: warnCategory,
          reason: warnReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWarnError(data.error || "Could not issue warning.");
      } else if (data.warning) {
        onWarningsChange([
          {
            id: data.warning.id,
            membershipId: data.warning.membershipId,
            issuedByName: data.warning.issuedByName,
            source: data.warning.source,
            category: data.warning.category,
            reason: data.warning.reason,
            acknowledgedAt: null,
            createdAt: data.warning.createdAt,
          },
          ...warnings,
        ]);
        setWarnReason("");
        setShowWarningModal(false);
        setEditNotice(`Warning sent to ${selectedMember.fullName}.`);
        setTimeout(() => setEditNotice(null), 3500);
      }
    } finally {
      setIssuingWarning(false);
    }
  }

  async function handleGenerateRecoveryCode(member: MemberItem) {
    setIssuingRecovery(true);
    setEditError(null);
    setCopiedRecovery(false);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/members/recovery-code`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ membershipId: member.id }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Could not generate recovery code.");
      } else {
        setRecoveryInfo({
          code: data.code,
          memberName: data.memberName,
          loginHint: data.loginHint,
          recoveryUrl: data.recoveryUrl,
          expiresMinutes: data.expiresMinutes || 15,
        });
      }
    } finally {
      setIssuingRecovery(false);
    }
  }

  function openFollowUpModal(member: MemberItem) {
    setFuStatus(
      member.followUpStatus === "CONTACTED"
        ? "CONTACTED"
        : member.followUpStatus === "PENDING"
          ? "FOLLOWED_UP"
          : "FOLLOWED_UP"
    );
    setFuNotes(member.followUpNotes || "");
    setFuStage(member.discipleshipStage || 1);
    setShowFollowUpModal(true);
  }

  async function handleSaveFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember) return;
    setSavingFollowUp(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: selectedMember.id,
          followUpStatus: fuStatus,
          followUpNotes: fuNotes.trim() || null,
          discipleshipStage: fuStage,
        }),
      });
      const data = await res.json();
      if (res.ok && data.member) {
        const m = data.member;
        onMembersChange(
          members.map((item) =>
            item.id === selectedMember.id
              ? {
                  ...item,
                  followUpStatus: m.followUpStatus || fuStatus,
                  lastFollowedUpAt: m.lastFollowedUpAt || null,
                  followedUpByName: m.followedUpByName || null,
                  followUpNotes: m.followUpNotes || null,
                  discipleshipStage: m.discipleshipStage ?? fuStage,
                }
              : item
          )
        );
        setShowFollowUpModal(false);
        setEditNotice(
          `Follow-up updated for ${selectedMember.fullName}!`
        );
        setTimeout(() => setEditNotice(null), 3500);
      }
    } finally {
      setSavingFollowUp(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      // Pastors/Admins ONLY update church designation, role, leader & life group (NEVER personal info!)
      const payload: Record<string, unknown> = {
        membershipId: selectedMember.id,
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
                  coverUrl: m.user.coverUrl !== undefined ? m.user.coverUrl : item.coverUrl,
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

  async function handleProfileMediaUpload(
    member: MemberItem,
    kind: "avatar" | "cover",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProfileMedia(kind);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: kind === "cover" ? 1100 : 320,
        maxHeight: kind === "cover" ? 460 : 320,
        quality: kind === "cover" ? 0.78 : 0.82,
      });
      const isSelf = member.id === currentMembershipId;
      const endpoint = isSelf
        ? "/api/auth/media"
        : `/api/churches/${churchSlug}/members`;
      const method = isSelf ? "POST" : "PATCH";
      const body = isSelf
        ? kind === "cover"
          ? { coverUrl: compressed }
          : { avatarUrl: compressed }
        : {
            membershipId: member.id,
            ...(kind === "cover"
              ? { coverUrl: compressed }
              : { avatarUrl: compressed }),
          };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        onMembersChange(
          members.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  ...(kind === "cover"
                    ? { coverUrl: compressed }
                    : { avatarUrl: compressed }),
                }
              : m
          )
        );
        if (isSelf) {
          onOwnMediaUpdated?.(
            kind === "cover" ? { coverUrl: compressed } : { avatarUrl: compressed }
          );
        }
        setEditNotice(
          kind === "cover"
            ? "Cover photo updated!"
            : "Profile photo updated!"
        );
        setTimeout(() => setEditNotice(null), 3000);
      }
    } finally {
      setUploadingProfileMedia(null);
    }
  }

  function openApproveModal(member: MemberItem) {
    setApproveTarget(member);
    setApproveRole("MEMBER");
    setApproveMinistryTitle("Member");
    setApproveStatus("ACTIVE");
    setApproveLeaderId(member.invitedByMembershipId || currentMembershipId || "");
    setApproveGroupId("");
  }

  async function handleConfirmApprove(e: React.FormEvent) {
    e.preventDefault();
    if (!approveTarget) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: approveTarget.id,
          role: approveRole,
          ministryTitle: approveMinistryTitle,
          memberStatus: approveStatus,
          invitedByMembershipId: approveLeaderId || null,
          lifeGroupId: approveGroupId || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.member) {
        const m = data.member;
        onMembersChange(
          members.map((item) =>
            item.id === approveTarget.id
              ? {
                  ...item,
                  role: m.role,
                  ministryTitle: m.ministryTitle || null,
                  memberStatus: m.memberStatus,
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
        setApproveTarget(null);
        setEditNotice(
          `${approveTarget.fullName} approved & designated as ${approveMinistryTitle}!`
        );
        setTimeout(() => setEditNotice(null), 4000);
      }
    } finally {
      setApproving(false);
    }
  }

  async function handleDeclineMember(member: MemberItem) {
    setDecliningId(member.id);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/members?membershipId=${encodeURIComponent(
          member.id
        )}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onMembersChange(members.filter((m) => m.id !== member.id));
      }
    } finally {
      setDecliningId(null);
    }
  }

  // =========================================================================
  // MEMBER PROFILE SCREEN (Facebook-Style Cover + Profile Photo + Downline)
  // =========================================================================
  if (selectedMember) {
    const color =
      AVATAR_COLORS[selectedMember.fullName.length % AVATAR_COLORS.length];
    const displayEmail = formatDisplayEmail(selectedMember.email);
    const inviter = selectedMember.invitedByMembershipId
      ? memberById.get(selectedMember.invitedByMembershipId)
      : null;
    const directInvites = approvedMembers.filter(
      (m) => m.invitedByMembershipId === selectedMember.id
    );
    const totalDownlineIds = collectDownlineIds(selectedMember.id, approvedMembers);
    const isViewingSelf = selectedMember.id === currentMembershipId;
    // STRICT PRIVACY: Only the member themselves can edit their own photos & personal profile!
    const canEditPhotos = isViewingSelf;
    const memberWarnings = warnings.filter(
      (w) => w.membershipId === selectedMember.id
    );
    const memberPosts = posts.filter(
      (p) => p.authorId === selectedMember.userId && p.status === "PUBLISHED"
    );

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
          <div className="flex flex-wrap items-center gap-2">
            {!isViewingSelf && currentMembershipId && (
              <button
                onClick={() => onStartDirectMessage(selectedMember.userId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/15 px-3 py-1.5 text-[11px] font-extrabold text-[#e5b454] hover:bg-[#e5b454]/25"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Message
              </button>
            )}
            {isViewingSelf && (
              <button
                onClick={() => {
                  setEditName(selectedMember.fullName);
                  setEditPhone(selectedMember.phone || "");
                  setEditBirthday(selectedMember.birthday || "");
                  setEditAddress(selectedMember.address || "");
                  setEditError(null);
                  setShowSelfEditModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-1.5 text-[11px] font-extrabold text-[#090b10] hover:brightness-110"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit My Profile
              </button>
            )}
            {canManage && !isViewingSelf && (
              <>
                <button
                  onClick={() => openEditModal(selectedMember)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-1.5 text-[11px] font-extrabold text-[#090b10] hover:brightness-110"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Designate / Transfer
                </button>
                {canAssignHighRoles && selectedMember.role !== "OWNER" && (
                  <button
                    onClick={() => handleGenerateRecoveryCode(selectedMember)}
                    disabled={issuingRecovery}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-[11px] font-extrabold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
                    title="Generate a 1-time 6-digit password reset code for this member"
                  >
                    {issuingRecovery ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )}
                    Recovery Code
                  </button>
                )}
                {selectedMember.role !== "OWNER" && (
                  <button
                    onClick={() => {
                      setWarnCategory("CONDUCT");
                      setWarnReason("");
                      setWarnError(null);
                      setShowWarningModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-[11px] font-extrabold text-amber-300 hover:bg-amber-500/25"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Issue Warning
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {editNotice && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300">
            {editNotice}
          </div>
        )}

        {/* FACEBOOK-STYLE COVER PHOTO + OVERLAPPING PROFILE PIC CARD */}
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821]">
          {/* Cover Photo Banner (Clickable to view full-size!) */}
          <div className="relative h-36 w-full bg-gradient-to-r from-[#2c2111] via-[#1c1710] to-[#111520] sm:h-44">
            {selectedMember.coverUrl && (
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    images: [selectedMember.coverUrl!],
                    index: 0,
                    caption: `${selectedMember.fullName} — Cover Photo`,
                  })
                }
                className="block h-full w-full text-left"
                title="Tap to view cover photo"
              >
                <img
                  src={selectedMember.coverUrl}
                  alt={`${selectedMember.fullName} cover`}
                  className="h-full w-full object-cover transition hover:brightness-110"
                />
              </button>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141821] via-transparent to-transparent" />
            {canEditPhotos && (
              <label className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md hover:border-[#e5b454]">
                {uploadingProfileMedia === "cover" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e5b454]" />
                ) : (
                  <Camera className="h-3.5 w-3.5 text-[#e5b454]" />
                )}
                {selectedMember.coverUrl ? "Edit Cover" : "Add Cover Photo"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleProfileMediaUpload(selectedMember, "cover", e)
                  }
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="px-5 pb-5 pt-2">
            <div className="flex flex-wrap items-end gap-4">
              {/* Overlapping Circular Profile Photo (Clickable to view full-size!) */}
              <div className="relative -mt-12 shrink-0">
                {selectedMember.avatarUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        images: [selectedMember.avatarUrl!],
                        index: 0,
                        caption: `${selectedMember.fullName} — Profile Photo`,
                      })
                    }
                    className="block rounded-full"
                    title="Tap to view profile picture"
                  >
                    <img
                      src={selectedMember.avatarUrl}
                      alt={selectedMember.fullName}
                      className="h-20 w-20 rounded-full border-4 border-[#141821] object-cover shadow-xl transition hover:scale-105"
                    />
                  </button>
                ) : (
                  <div
                    className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-[#141821] text-2xl font-extrabold text-[#090b10] shadow-xl"
                    style={{ backgroundColor: color }}
                  >
                    {initials(selectedMember.fullName)}
                  </div>
                )}
                {canEditPhotos && (
                  <label
                    className="absolute bottom-0 right-0 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-[#141821] bg-[#e5b454] text-[#090b10] shadow-md hover:brightness-110"
                    title="Upload Profile Picture"
                  >
                    {uploadingProfileMedia === "avatar" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleProfileMediaUpload(selectedMember, "avatar", e)
                      }
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="min-w-0 flex-1 pb-0.5">
                <h3 className="truncate text-xl font-extrabold text-white">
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
        </div>

        {/* Profile Sub-tabs (Facebook-Style: Overview | Posts | Level | Downline | Attend) */}
        <div className="grid grid-cols-5 gap-1 rounded-2xl border border-white/10 bg-[#141821] p-1 text-[10px] font-bold sm:text-[11px]">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "posts", label: `Posts (${memberPosts.length})` },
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

        {/* MEMBER POSTS TIMELINE (Viewable by every member just like Facebook!) */}
        {(profileTab === "posts" ||
          (profileTab === "overview" && memberPosts.length > 0)) && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-white">
                {selectedMember.fullName}&apos;s Posts ({memberPosts.length})
              </h4>
              {profileTab === "overview" && memberPosts.length > 2 && (
                <button
                  onClick={() => setProfileTab("posts")}
                  className="text-xs font-bold text-[#e5b454] hover:underline"
                >
                  View all posts →
                </button>
              )}
            </div>

            {memberPosts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/10 bg-[#141821] p-6 text-center text-xs text-slate-400">
                No published posts from {selectedMember.fullName} yet.
              </div>
            ) : (
              (profileTab === "overview"
                ? memberPosts.slice(0, 2)
                : memberPosts
              ).map((post) => {
                const postImages =
                  post.imageUrls && post.imageUrls.length > 0
                    ? post.imageUrls
                    : post.imageUrl
                      ? [post.imageUrl]
                      : [];
                const activeRx = REACTION_TYPES.filter(
                  (r) => (post.reactions?.[r] || 0) > 0
                );
                return (
                  <article
                    key={post.id}
                    className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821]"
                  >
                    <div className="p-4 pb-2.5">
                      <p className="text-[10px] text-slate-400">
                        {formatDateTime(post.createdAt)}
                        {post.postType !== "GENERAL"
                          ? ` • ${post.postType}`
                          : ""}
                      </p>
                      {post.content && (
                        <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-100">
                          {post.content}
                        </p>
                      )}
                    </div>

                    {postImages.length > 0 && (
                      <div
                        className={`grid gap-0.5 border-y border-white/5 bg-black ${
                          postImages.length === 1
                            ? "grid-cols-1"
                            : "grid-cols-2"
                        }`}
                      >
                        {postImages.map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() =>
                              setLightbox({
                                images: postImages,
                                index: i,
                                caption: `${selectedMember.fullName}'s Post`,
                              })
                            }
                            className="block overflow-hidden"
                          >
                            <img
                              src={src}
                              alt={`Post photo ${i + 1}`}
                              className={`w-full object-cover transition hover:opacity-90 ${
                                postImages.length === 1
                                  ? "max-h-80 object-contain"
                                  : "h-40"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between px-4 py-2.5 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        {activeRx.map((r) => (
                          <span key={r}>{REACTION_META[r].emoji}</span>
                        ))}
                        <span>
                          {post.likeCount}{" "}
                          {post.likeCount === 1 ? "reaction" : "reactions"}
                        </span>
                      </span>
                      <span>
                        {post.comments.length}{" "}
                        {post.comments.length === 1 ? "comment" : "comments"}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* Full-Screen Photo Lightbox for Profile Pic, Cover Photo & Post Photos */}
        {lightbox && (
          <PhotoLightbox
            images={lightbox.images}
            initialIndex={lightbox.index}
            caption={lightbox.caption}
            onClose={() => setLightbox(null)}
          />
        )}

        {/* PASTOR 6-DIGIT MEMBER RECOVERY CODE MODAL (Privacy-Safe Password Reset!) */}
        {recoveryInfo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-3xl border border-sky-400/40 bg-[#121620] p-6">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                  <KeyRound className="h-4 w-4 text-sky-400" />
                  Member Password Recovery Code
                </h3>
                <button
                  type="button"
                  onClick={() => setRecoveryInfo(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">
                Give this 1-time 6-digit code to{" "}
                <strong className="text-white">{recoveryInfo.memberName}</strong> so they can set their own new password on their phone (valid for{" "}
                <strong>{recoveryInfo.expiresMinutes} minutes</strong>).
              </p>

              <div className="rounded-2xl border border-[#e5b454]/40 bg-[#0b0e15] p-4 text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  6-Digit Recovery Code
                </p>
                <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.35em] text-[#e5b454]">
                  {recoveryInfo.code}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                  Member Login ID:{" "}
                  <strong className="text-white">{recoveryInfo.loginHint}</strong>
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0b0e15] p-3 text-[11px] leading-relaxed text-slate-300 space-y-1">
                <p className="font-bold text-white">Easiest Way (1-Tap Link):</p>
                <p>
                  Send the copied link below to{" "}
                  <strong className="text-white">{recoveryInfo.memberName}</strong>. When they tap it on their new phone, their number (
                  <strong className="text-[#e5b454]">{recoveryInfo.loginHint}</strong>) and code (
                  <strong className="text-[#e5b454]">{recoveryInfo.code}</strong>) are already pre-filled — they just set a new password!
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const msg = recoveryInfo.recoveryUrl
                      ? `ChurchOne Password Reset for ${recoveryInfo.memberName}:\nTap this 1-tap link on your new phone (valid ${recoveryInfo.expiresMinutes} mins):\n${recoveryInfo.recoveryUrl}\n\n(Login ID: ${recoveryInfo.loginHint} | Code: ${recoveryInfo.code})`
                      : `ChurchOne Password Reset for ${recoveryInfo.memberName}:\n1. Open ChurchOne -> Sign In -> Forgot Password\n2. Tap "I Have a 6-Digit Pastor Recovery Code"\n3. Enter: ${recoveryInfo.loginHint}\n4. Code: ${recoveryInfo.code} (valid ${recoveryInfo.expiresMinutes} mins)\n5. Set your new password.`;
                    await navigator.clipboard.writeText(msg).catch(() => {});
                    setCopiedRecovery(true);
                    setTimeout(() => setCopiedRecovery(false), 2500);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-[#090b10] hover:bg-sky-400"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedRecovery ? "1-Tap Link & Code Copied!" : "Copy 1-Tap Reset Link"}
                </button>
                <button
                  type="button"
                  onClick={() => setRecoveryInfo(null)}
                  className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-white/5"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PASTORAL FOLLOW-UP & JOURNEY WITH CHRIST MODAL */}
        {showFollowUpModal && canManage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleSaveFollowUp}
              className="w-full max-w-md space-y-3.5 rounded-3xl border border-[#e5b454]/40 bg-[#121620] p-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Log Member Follow-Up
                  </h3>
                  <p className="text-xs text-[#e5b454]">
                    {selectedMember.fullName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFollowUpModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Follow-Up Status
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "PENDING", label: "Needs Follow-Up" },
                      { id: "CONTACTED", label: "Contacted" },
                      { id: "FOLLOWED_UP", label: "Followed Up ✓" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFuStatus(opt.id)}
                      className={`rounded-xl border px-2 py-2 text-[11px] font-extrabold transition ${
                        fuStatus === opt.id
                          ? "border-[#e5b454] bg-[#e5b454]/20 text-[#e5b454]"
                          : "border-white/10 bg-[#0b0e15] text-slate-400 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Journey with Christ Level (1–5)
                </label>
                <select
                  value={fuStage}
                  onChange={(e) => setFuStage(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  {DISCIPLESHIP_STAGES.map((st) => (
                    <option key={st.stage} value={st.stage}>
                      Level {st.stage}: {st.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Pastoral Care / Follow-Up Notes
                </label>
                <textarea
                  rows={3}
                  value={fuNotes}
                  onChange={(e) => setFuNotes(e.target.value)}
                  placeholder="e.g., Called & prayed together, invited to Wednesday Life Group, started Lesson 1..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <button
                type="submit"
                disabled={savingFollowUp}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
              >
                {savingFollowUp && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Save Follow-Up Record
              </button>
            </form>
          </div>
        )}

        {/* Discipleship Journey 5-Stage Tracker + New Member Follow-Up Care */}
        {(profileTab === "overview" || profileTab === "discipleship") && (
          <div className="space-y-3">
            {/* Pastoral Follow-Up Care Card (Visible to Pastors & Leaders!) */}
            {canManage && selectedMember.role !== "OWNER" && (
              <div
                className={`rounded-3xl border p-4 space-y-2.5 ${
                  selectedMember.followUpStatus === "FOLLOWED_UP"
                    ? "border-emerald-500/35 bg-emerald-500/10"
                    : selectedMember.followUpStatus === "CONTACTED"
                      ? "border-amber-500/40 bg-amber-500/10"
                      : "border-rose-500/40 bg-rose-500/10"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                      Journey with Christ • Follow-Up Care
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-white">
                      {selectedMember.followUpStatus === "FOLLOWED_UP"
                        ? "✅ Followed Up"
                        : selectedMember.followUpStatus === "CONTACTED"
                          ? "🟡 Contacted (In Progress)"
                          : "🔴 Needs Pastoral Follow-Up"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openFollowUpModal(selectedMember)}
                    className="rounded-xl bg-[#e5b454] px-3.5 py-2 text-xs font-extrabold text-[#090b10] hover:brightness-110"
                  >
                    Log Follow-Up
                  </button>
                </div>

                {selectedMember.lastFollowedUpAt && (
                  <p className="text-[11px] text-slate-300">
                    Last follow-up:{" "}
                    <strong className="text-white">
                      {formatDateTime(selectedMember.lastFollowedUpAt)}
                    </strong>
                    {selectedMember.followedUpByName
                      ? ` by ${selectedMember.followedUpByName}`
                      : ""}
                  </p>
                )}

                {selectedMember.followUpNotes && (
                  <p className="rounded-xl border border-white/10 bg-[#0b0e15]/80 px-3 py-2 text-xs text-slate-200">
                    {selectedMember.followUpNotes}
                  </p>
                )}
              </div>
            )}

            <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                Discipleship Journey (Journey with Christ)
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

            {/* Discipleship Growth Status (Growing / Stagnant / Stopped) */}
            <div className="mt-4 border-t border-white/10 pt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Growth Status (Discipleship Tracker)
                </p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    selectedMember.discipleshipHealth === "STOPPED"
                      ? "bg-rose-500/20 text-rose-300"
                      : selectedMember.discipleshipHealth === "STAGNANT"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {selectedMember.discipleshipHealth === "STOPPED"
                    ? "🔴 Stopped / Mi-undang"
                    : selectedMember.discipleshipHealth === "STAGNANT"
                      ? "🟡 Stagnant"
                      : "🟢 Growing / Nagpadayon"}
                </span>
              </div>

              {canManage && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {
                          id: "GROWING" as const,
                          label: "Growing 🌱",
                          active:
                            "border-emerald-400 bg-emerald-500/20 text-emerald-300",
                        },
                        {
                          id: "STAGNANT" as const,
                          label: "Stagnant ⚠️",
                          active:
                            "border-amber-400 bg-amber-500/20 text-amber-300",
                        },
                        {
                          id: "STOPPED" as const,
                          label: "Stopped 🔴",
                          active: "border-rose-400 bg-rose-500/20 text-rose-300",
                        },
                      ] as const
                    ).map((opt) => {
                      const active =
                        (selectedMember.discipleshipHealth || "GROWING") ===
                        opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={updatingHealthId === selectedMember.id}
                          onClick={() =>
                            handleUpdateDiscipleshipHealth(
                              selectedMember,
                              opt.id
                            )
                          }
                          className={`rounded-xl border py-2 text-[11px] font-extrabold transition ${
                            active
                              ? opt.active
                              : "border-white/10 bg-[#0b0e15] text-slate-400 hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={discNotesDraft}
                      onChange={(e) => setDiscNotesDraft(e.target.value)}
                      placeholder={
                        selectedMember.discipleshipNotes ||
                        "Add discipleship growth note (e.g. Lesson 3 done, needs visit)..."
                      }
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                    />
                    <button
                      type="button"
                      disabled={savingDiscNotes || !discNotesDraft.trim()}
                      onClick={async () => {
                        setSavingDiscNotes(true);
                        await handleUpdateDiscipleshipHealth(
                          selectedMember,
                          (selectedMember.discipleshipHealth as
                            | "GROWING"
                            | "STAGNANT"
                            | "STOPPED") || "GROWING",
                          discNotesDraft
                        );
                        setDiscNotesDraft("");
                        setSavingDiscNotes(false);
                        setEditNotice("Discipleship growth note saved!");
                        setTimeout(() => setEditNotice(null), 2500);
                      }}
                      className="rounded-xl bg-[#e5b454] px-3 py-2 text-xs font-extrabold text-[#090b10] disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </>
              )}

              {selectedMember.discipleshipNotes && (
                <p className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-slate-200">
                  📝 {selectedMember.discipleshipNotes}
                </p>
              )}
            </div>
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

        {/* Warnings & Violation History (Visible to Pastors/Admins & the member themselves) */}
        {(canManage || isViewingSelf) && memberWarnings.length > 0 && (
          <div className="rounded-3xl border border-amber-500/35 bg-[#1c150c] p-5 space-y-2.5">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              Violation Warnings ({memberWarnings.length})
            </h4>
            <div className="space-y-2">
              {memberWarnings.map((w) => (
                <div
                  key={w.id}
                  className="rounded-2xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold text-amber-300">
                      {w.source === "SYSTEM_AUTO"
                        ? "Automatic Safety System"
                        : `Pastor Warning (${w.issuedByName})`}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {formatDateTime(w.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-200">{w.reason}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Category: {w.category} •{" "}
                    {w.acknowledgedAt ? "Acknowledged ✓" : "Unacknowledged"}
                  </p>
                </div>
              ))}
            </div>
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

        {/* Designate Role & Transfer Leader Modal (Pastors/Admins — View-Only on Personal Info!) */}
        {showEditModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Designate Role &amp; Transfer Leader
                  </h3>
                  <p className="text-xs text-[#e5b454]">{selectedMember.fullName}</p>
                </div>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mb-3 rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-[11px] text-slate-400">
                Personal details (name, phone, photo, cover, birthday) are owned and edited only by the member. Here you manage their ministry role &amp; church group.
              </p>

              {editError && (
                <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {editError}
                </div>
              )}

              <form onSubmit={handleSaveEdit} className="space-y-3">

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
                  Save Designation Changes
                </button>
              </form>
            </div>
          </div>
        )}

        {/* SELF-EDIT PERSONAL PROFILE MODAL (Member's own details only!) */}
        {showSelfEditModal && isViewingSelf && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121620] p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-white">
                  Edit My Personal Profile
                </h3>
                <button
                  onClick={() => setShowSelfEditModal(false)}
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
              <form onSubmit={handleSaveSelfProfile} className="space-y-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                      Mobile Number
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
                      Birthday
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
                    Address
                  </label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    placeholder="Barangay / City"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingSelfEdit}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
                >
                  {savingSelfEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save My Profile
                </button>
              </form>
            </div>
          </div>
        )}

        {/* PASTOR ISSUE WARNING MODAL */}
        {showWarningModal && canManage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleIssueWarning}
              className="w-full max-w-md space-y-3.5 rounded-3xl border border-amber-500/40 bg-[#121620] p-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    Issue Pastoral Warning
                  </h3>
                  <p className="text-xs text-slate-300">{selectedMember.fullName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWarningModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {warnError && (
                <div className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
                  {warnError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Violation Category
                </label>
                <select
                  value={warnCategory}
                  onChange={(e) =>
                    setWarnCategory(
                      e.target.value as
                        | "CONDUCT"
                        | "PROFANITY"
                        | "INAPPROPRIATE_MEDIA"
                        | "SPAM"
                        | "OTHER"
                    )
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="CONDUCT">Community Conduct Violation</option>
                  <option value="PROFANITY">Bad Words / Offensive Language</option>
                  <option value="INAPPROPRIATE_MEDIA">Inappropriate Photo / Media</option>
                  <option value="SPAM">Spam / Unauthorized Links</option>
                  <option value="OTHER">Other Pastoral Notice</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Warning Message to Member *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={warnReason}
                  onChange={(e) => setWarnReason(e.target.value)}
                  placeholder="Write a clear, respectful pastoral warning..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
              <button
                type="submit"
                disabled={issuingWarning}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-[#090b10] hover:bg-amber-300 disabled:opacity-60"
              >
                {issuingWarning && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Warning Notice
              </button>
            </form>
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

      {editNotice && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300">
          {editNotice}
        </div>
      )}

      {/* Filter Pills including Pastor Pending Approval Queue & Downline */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "ALL" as const, label: `All (${approvedMembers.length})` },
            ...(canAssignHighRoles
              ? [
                  {
                    id: "PENDING" as const,
                    label: `Pending Approval (${pendingMembers.length})`,
                  },
                ]
              : []),
            ...(canManage
              ? [
                  {
                    id: "DISCIPLESHIP" as const,
                    label: "Discipleship Tracker",
                  },
                  {
                    id: "FOLLOW_UP" as const,
                    label: `Follow-Up (${needsFollowUpCount} pending)`,
                  },
                ]
              : []),
            ...(currentMembershipId
              ? [{ id: "DOWNLINE" as const, label: `My Downline (${myDownlineSet.size})` }]
              : []),
            { id: "LEADERS" as const, label: `Pastors & Leaders (${leaderList.length})` },
            { id: "NEW_BELIEVERS" as const, label: `New Believers (${newBelieverCount})` },
          ]
        ).map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilter(pill.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              filter === pill.id
                ? "bg-[#e5b454] text-[#090b10]"
                : pill.id === "PENDING" && pendingMembers.length > 0
                  ? "border border-[#e5b454] bg-[#e5b454]/15 text-[#e5b454]"
                  : "border border-white/10 bg-[#141821] text-slate-300 hover:border-white/25"
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* DISCIPLESHIP GROWTH TRACKER SUMMARY PANEL (Growing / Stagnant / Stopped + 5-Level Funnel) */}
      {filter === "DISCIPLESHIP" && canManage && (
        <div className="space-y-3 rounded-3xl border border-[#e5b454]/30 bg-[#141821] p-4">
          <div>
            <h3 className="text-sm font-extrabold text-white">
              Discipleship Growth Tracker
            </h3>
            <p className="text-[11px] text-slate-400">
              Monitor kinsa ang nagpadayon (Growing), nag-stagnant, ug mi-undang (Stopped) sa ilang Journey with Christ.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: "GROWING" as const,
                  label: "Growing 🌱",
                  sub: "Nagpadayon",
                  count: approvedMembers.filter(
                    (m) => (m.discipleshipHealth || "GROWING") === "GROWING"
                  ).length,
                  cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
                },
                {
                  id: "STAGNANT" as const,
                  label: "Stagnant ⚠️",
                  sub: "Slowing down",
                  count: approvedMembers.filter(
                    (m) => m.discipleshipHealth === "STAGNANT"
                  ).length,
                  cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
                },
                {
                  id: "STOPPED" as const,
                  label: "Stopped 🔴",
                  sub: "Mi-undang",
                  count: approvedMembers.filter(
                    (m) => m.discipleshipHealth === "STOPPED"
                  ).length,
                  cls: "border-rose-500/40 bg-rose-500/15 text-rose-300",
                },
              ] as const
            ).map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() =>
                  setHealthFilter(healthFilter === card.id ? "ALL" : card.id)
                }
                className={`rounded-2xl border p-3 text-left transition ${card.cls} ${
                  healthFilter === card.id ? "ring-2 ring-white" : ""
                }`}
              >
                <p className="text-[10px] font-extrabold">{card.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-white">
                  {card.count}
                </p>
                <p className="text-[9px] opacity-80">{card.sub}</p>
              </button>
            ))}
          </div>

          {/* 5-Stage Growth Funnel */}
          <div className="grid grid-cols-5 gap-1.5 pt-1 text-center">
            {DISCIPLESHIP_STAGES.map((st) => {
              const cnt = approvedMembers.filter(
                (m) => m.discipleshipStage === st.stage
              ).length;
              return (
                <div
                  key={st.stage}
                  className="rounded-xl border border-white/10 bg-[#0b0e15] px-1 py-2"
                >
                  <p className="text-xs font-extrabold text-[#e5b454]">{cnt}</p>
                  <p className="truncate text-[9px] font-semibold text-slate-400">
                    Lv {st.stage} {st.short}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Member Rows OR Pending Pastor Approval Cards */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#141821] p-8 text-center text-xs text-slate-400">
            {filter === "PENDING"
              ? "No pending membership requests right now. New members who scan your Church Invite QR will appear here for your approval."
              : filter === "DOWNLINE"
                ? "No invites under your downline yet."
                : "No members match your filter."}
          </div>
        ) : filter === "PENDING" ? (
          filtered.map((m) => {
            const color = AVATAR_COLORS[m.fullName.length % AVATAR_COLORS.length];
            const cleanEmail = formatDisplayEmail(m.email);
            return (
              <div
                key={m.id}
                className="rounded-2xl border border-[#e5b454]/40 bg-[#19150d] p-4 space-y-3"
              >
                <div className="flex items-center gap-3">
                  {m.avatarUrl ? (
                    <img
                      src={m.avatarUrl}
                      alt={m.fullName}
                      className="h-12 w-12 shrink-0 rounded-full border-2 border-[#e5b454]/50 object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-[#090b10]"
                      style={{ backgroundColor: color }}
                    >
                      {initials(m.fullName)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-white">
                        {m.fullName}
                      </p>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-extrabold text-amber-300">
                        <Clock className="h-2.5 w-2.5" />
                        Pending Approval
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-300">
                      {AGE_GROUP_LABELS[m.ageGroup] || m.ageGroup}
                      {m.phone ? ` • ${m.phone}` : ""}
                      {cleanEmail ? ` • ${cleanEmail}` : ""}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Requested {formatDate(m.joinedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => openApproveModal(m)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-[#090b10] hover:bg-emerald-400"
                  >
                    <UserCheck className="h-4 w-4" />
                    Approve &amp; Designate Role
                  </button>
                  <button
                    onClick={() => handleDeclineMember(m)}
                    disabled={decliningId === m.id}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    {decliningId === m.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    Decline
                  </button>
                </div>
              </div>
            );
          })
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
                      {canManage && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                            m.discipleshipHealth === "STOPPED"
                              ? "bg-rose-500/20 text-rose-300"
                              : m.discipleshipHealth === "STAGNANT"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {m.discipleshipHealth === "STOPPED"
                            ? "Stopped"
                            : m.discipleshipHealth === "STAGNANT"
                              ? "Stagnant"
                              : "Growing"}
                        </span>
                      )}
                      {canManage && m.role !== "OWNER" && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                            m.followUpStatus === "FOLLOWED_UP"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : m.followUpStatus === "CONTACTED"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {m.followUpStatus === "FOLLOWED_UP"
                            ? "Followed Up ✓"
                            : m.followUpStatus === "CONTACTED"
                              ? "Contacted"
                              : "Needs Follow-Up"}
                        </span>
                      )}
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

      {/* Pastor Approval & Role Designation Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#e5b454]/40 bg-[#121620] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Approve &amp; Designate Member
                </h3>
                <p className="text-xs text-[#e5b454]">{approveTarget.fullName}</p>
              </div>
              <button
                onClick={() => setApproveTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmApprove} className="space-y-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Designate Ministry Position
                </label>
                <select
                  value={approveMinistryTitle}
                  onChange={(e) => setApproveMinistryTitle(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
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
                  Member Status
                </label>
                <select
                  value={approveStatus}
                  onChange={(e) => setApproveStatus(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="ACTIVE">Active Member</option>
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
                  App Access Role
                </label>
                <select
                  value={approveRole}
                  onChange={(e) => setApproveRole(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="MEMBER">Member (Standard Access)</option>
                  <option value="LEADER">Leader (Downline, Attendance &amp; Groups — No Finances)</option>
                  {isOwner && (
                    <option value="TREASURER">Finance Team (Treasury &amp; Reports Access)</option>
                  )}
                  <option value="ADMIN">Church Admin (Full Management)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Assign Under Leader (Optional)
                </label>
                <select
                  value={approveLeaderId}
                  onChange={(e) => setApproveLeaderId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="">Direct Church Member</option>
                  {approvedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.ministryTitle || ROLE_LABELS[m.role] || m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Assign Life Group (Optional)
                </label>
                <select
                  value={approveGroupId}
                  onChange={(e) => setApproveGroupId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  <option value="">Not assigned yet</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={approving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-[#090b10] hover:bg-emerald-400 disabled:opacity-60"
              >
                {approving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
                Approve &amp; Welcome to Church
              </button>
            </form>
          </div>
        </div>
      )}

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

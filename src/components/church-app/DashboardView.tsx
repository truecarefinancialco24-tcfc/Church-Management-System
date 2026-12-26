"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  Cake,
  Calendar,
  Camera,
  ClipboardCheck,
  Compass,
  Heart,
  HeartHandshake,
  Loader2,
  MessageCircle,
  Newspaper,
  Phone,
  PlayCircle,
  Radio,
  Sparkles,
  Target,
  TrendingUp,
  User,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { formatDateTime, STATUS_LABELS } from "@/lib/format";
import { REACTION_META, REACTION_TYPES } from "@/lib/post-utils";
import { compressImageFile } from "@/lib/image-compress";
import { ChurchEmblem } from "../ChurchEmblem";
import { PhotoLightbox } from "./PhotoLightbox";
import {
  AppScreen,
  AttendanceItem,
  ChurchInfo,
  ChurchPostItem,
  ChurchSermonItem,
  EventItem,
  LifeGroupItem,
  MemberItem,
  MemberWarningItem,
} from "./types";

interface DashboardViewProps {
  church: ChurchInfo;
  userId?: string | null;
  userName: string;
  userAvatarUrl?: string | null;
  isSignedIn: boolean;
  isMember: boolean;
  refLeaderId?: string | null;
  canAccessAdmin: boolean;
  canManageChurch: boolean;
  canManageFinance: boolean;
  canPostLive: boolean;
  hasLiveSermons: boolean;
  members: MemberItem[];
  groups: LifeGroupItem[];
  attendance: AttendanceItem[];
  events: EventItem[];
  sermons: ChurchSermonItem[];
  posts: ChurchPostItem[];
  myWarnings: MemberWarningItem[];
  latestAttendanceCount: number;
  onNavigate: (screen: AppScreen) => void;
  onOpenPendingApprovals?: () => void;
  onBannerUpdated?: (bannerUrl: string | null) => void;
  onPostsChange: (next: ChurchPostItem[]) => void;
  onLiveSermonCreated: (sermon: ChurchSermonItem) => void;
  onAcknowledgeWarning: (warningId: string) => void;
  onViewMemberProfile?: (userId: string) => void;
}

function getDaysUntilBirthday(birthdayStr: string | null): {
  days: number;
  label: string;
} | null {
  if (!birthdayStr) return null;
  const trimmed = birthdayStr.trim();
  if (!trimmed) return null;

  let month: number | null = null;
  let day: number | null = null;

  // Handle YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    // Handle MM/DD or MM-DD
    const mdMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?$/);
    if (mdMatch) {
      month = Number(mdMatch[1]);
      day = Number(mdMatch[2]);
    } else {
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) {
        month = parsed.getMonth() + 1;
        day = parsed.getDate();
      }
    }
  }

  if (!month || !day || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let nextBday = new Date(now.getFullYear(), month - 1, day);
  if (nextBday.getTime() < today.getTime()) {
    nextBday = new Date(now.getFullYear() + 1, month - 1, day);
  }
  const diffDays = Math.round(
    (nextBday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0 || diffDays > 14) return null;

  const shortMonth = nextBday.toLocaleString("en-US", { month: "short" });
  return {
    days: diffDays,
    label: `${shortMonth} ${day}`,
  };
}

export function DashboardView({
  church,
  userId = null,
  userName,
  userAvatarUrl = null,
  isSignedIn,
  isMember,
  refLeaderId,
  canAccessAdmin,
  canManageChurch,
  canManageFinance,
  canPostLive,
  hasLiveSermons,
  members,
  groups,
  attendance,
  events,
  sermons,
  posts,
  myWarnings,
  latestAttendanceCount,
  onNavigate,
  onOpenPendingApprovals,
  onBannerUpdated,
  onPostsChange,
  onLiveSermonCreated,
  onAcknowledgeWarning,
  onViewMemberProfile,
}: DashboardViewProps) {
  const [uploadingCover, setUploadingCover] = useState(false);
  const [churchLightbox, setChurchLightbox] = useState<{
    images: string[];
    caption: string;
  } | null>(null);
  const unacknowledgedWarnings = myWarnings.filter((w) => !w.acknowledgedAt);

  const pendingApprovals = members.filter(
    (m) => m.memberStatus === "PENDING_APPROVAL"
  );
  const approvedMembers = members.filter(
    (m) => m.memberStatus !== "PENDING_APPROVAL"
  );

  const newBelieversCount = approvedMembers.filter(
    (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
  ).length;

  async function handleChurchCoverUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !canManageChurch) return;
    setUploadingCover(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1100,
        maxHeight: 460,
        quality: 0.78,
      });
      const res = await fetch(`/api/churches/${church.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bannerUrl: compressed }),
      });
      if (res.ok) {
        onBannerUpdated?.(compressed);
      }
    } finally {
      setUploadingCover(false);
    }
  }

  const memberById = new Map(members.map((m) => [m.id, m]));

  // 1. Upcoming Birthdays (Next 14 Days)
  const upcomingBirthdays = members
    .map((m) => {
      const info = getDaysUntilBirthday(m.birthday);
      return info ? { member: m, ...info } : null;
    })
    .filter(
      (item): item is { member: MemberItem; days: number; label: string } =>
        item !== null
    )
    .sort((a, b) => a.days - b.days)
    .slice(0, 6);

  // 2. Follow-Up Alerts (Members / New Believers who missed last 2+ recorded Sundays)
  const uniqueDates = Array.from(
    new Set(attendance.map((a) => a.serviceDate))
  ).sort((a, b) => b.localeCompare(a));
  const lastTwoDates = uniqueDates.slice(0, 2);

  const followUpCandidates = canAccessAdmin
    ? members
        .filter((m) => {
          if (m.memberStatus === "INACTIVE") return false;
          const isPriorityStatus =
            m.memberStatus === "NEW_BELIEVER" ||
            m.memberStatus === "FIRST_TIMER" ||
            m.memberStatus === "IN_DISCIPLESHIP";

          if (lastTwoDates.length >= 2) {
            const attendedRecentTwo = attendance.some(
              (a) =>
                a.membershipId === m.id &&
                a.status === "PRESENT" &&
                lastTwoDates.includes(a.serviceDate)
            );
            return !attendedRecentTwo;
          }
          // Before 2 Sundays are logged, still flag New Believers / First Timers with 0 attendance
          if (!isPriorityStatus) return false;
          const hasAnyAttendance = attendance.some(
            (a) => a.membershipId === m.id && a.status === "PRESENT"
          );
          return !hasAnyAttendance;
        })
        .sort((a, b) => {
          const priority = (s: string) =>
            s === "NEW_BELIEVER" || s === "FIRST_TIMER"
              ? 0
              : s === "IN_DISCIPLESHIP"
                ? 1
                : 2;
          return priority(a.memberStatus) - priority(b.memberStatus);
        })
        .slice(0, 6)
    : [];

  const upcomingEvents = events
    .filter(
      (e) =>
        e.eventKind !== "GOAL_PLAN" &&
        new Date(e.startAt).getTime() >= Date.now() - 86400000
    )
    .slice(0, 3);

  const activeGoals = events
    .filter((e) => e.eventKind === "GOAL_PLAN")
    .slice(0, 2);

  const liveSermon = sermons.find((s) => s.isLive) || null;
  const firstName = userName.split(" ").slice(0, 2).join(" ");

  const hasIdentity = Boolean(
    church.vision || church.mission || church.churchGoal || church.coreValues
  );

  const refLeaderName = refLeaderId
    ? members.find((m) => m.id === refLeaderId)?.fullName || null
    : null;

  const registerHref = `/auth?mode=register&church=${encodeURIComponent(
    church.slug
  )}${refLeaderId ? `&ref=${encodeURIComponent(refLeaderId)}` : ""}&next=${encodeURIComponent(
    `/c/${church.slug}`
  )}`;

  return (
    <div className="space-y-5">
      {/* Guest QR Direct Onboarding Banner */}
      {!isSignedIn && (
        <div className="rounded-3xl border border-[#e5b454]/45 bg-gradient-to-r from-[#281f0f] via-[#1c1710] to-[#141821] p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#e5b454]">
                Welcome to {church.name}!
              </p>
              <p className="mt-0.5 text-xs text-slate-200">
                {refLeaderName ? (
                  <>
                    Invited by <strong className="text-[#e5b454]">{refLeaderName}</strong> — create your free member account to join {church.name} right away.
                  </>
                ) : (
                  <>
                    Create your member account to join Life Groups, watch Live Services, submit prayer requests, and get your Digital Member QR ID.
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={registerHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-4 py-2 text-xs font-extrabold text-[#090b10]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Create Member Account
            </Link>
            <Link
              href={`/auth?next=/c/${church.slug}`}
              className="inline-flex items-center rounded-xl border border-white/15 bg-[#0b0e15] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
            >
              Already have an account? Sign In
            </Link>
          </div>
        </div>
      )}

      {/* UNACKNOWLEDGED PASTORAL OR AUTOMATIC SYSTEM WARNING BANNER */}
      {unacknowledgedWarnings.length > 0 && (
        <div className="space-y-2.5">
          {unacknowledgedWarnings.map((w) => (
            <div
              key={w.id}
              className="rounded-2xl border border-amber-500/50 bg-gradient-to-r from-[#2c1b0e] to-[#1a1310] p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    {w.source === "SYSTEM_AUTO"
                      ? "Automatic Church Safety Warning"
                      : `Pastoral Warning from ${w.issuedByName}`}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-white">
                    {w.reason}
                  </p>
                </div>
              </div>
              <button
                onClick={() => onAcknowledgeWarning(w.id)}
                className="rounded-xl bg-amber-400 px-3.5 py-1.5 text-[11px] font-extrabold text-[#090b10] hover:bg-amber-300"
              >
                I Understand &amp; Acknowledge
              </button>
            </div>
          ))}
        </div>
      )}

      {/* PASTOR PENDING APPROVAL ALERT BANNER */}
      {canManageChurch && pendingApprovals.length > 0 && (
        <button
          onClick={() =>
            onOpenPendingApprovals
              ? onOpenPendingApprovals()
              : onNavigate("members")
          }
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#e5b454]/60 bg-gradient-to-r from-[#2e230d] via-[#1f190e] to-[#141821] p-4 text-left shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e5b454] text-[#090b10] shadow-md">
              <UserCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5b454]">
                Pastor Approval Needed
              </p>
              <p className="truncate text-sm font-extrabold text-white">
                {pendingApprovals.length} new member
                {pendingApprovals.length === 1 ? "" : "s"} waiting for your approval &amp; role designation
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-[#e5b454] px-3 py-1.5 text-[11px] font-extrabold text-[#090b10]">
            Review →
          </span>
        </button>
      )}

      {/* FACEBOOK-STYLE CHURCH COVER PHOTO + OVERLAPPING LOGO HERO */}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821] shadow-xl">
        {/* Wide Cover Photo (Clickable to view full-size!) */}
        <div className="relative h-36 w-full bg-gradient-to-br from-[#2b2113] via-[#1b1610] to-[#11151f] sm:h-44">
          {church.bannerUrl ? (
            <button
              type="button"
              onClick={() =>
                setChurchLightbox({
                  images: [church.bannerUrl!],
                  caption: `${church.name} — Cover Photo`,
                })
              }
              className="block h-full w-full"
              title="Tap to view church cover photo"
            >
              <img
                src={church.bannerUrl}
                alt={`${church.name} cover`}
                className="h-full w-full object-cover transition hover:brightness-110"
              />
            </button>
          ) : (
            <div
              className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full opacity-30 blur-3xl"
              style={{ backgroundColor: church.primaryColor }}
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141821] via-[#141821]/25 to-transparent" />
          {canManageChurch && (
            <label className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md hover:border-[#e5b454]">
              {uploadingCover ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e5b454]" />
              ) : (
                <Camera className="h-3.5 w-3.5 text-[#e5b454]" />
              )}
              {church.bannerUrl ? "Change Cover" : "Add Cover Photo"}
              <input
                type="file"
                accept="image/*"
                onChange={handleChurchCoverUpload}
                className="hidden"
              />
            </label>
          )}
        </div>

        {/* Overlapping Church Logo + Welcome Header */}
        <div className="relative px-5 pb-5 pt-2">
          <div className="flex items-end gap-3.5">
            {church.logoUrl ? (
              <button
                type="button"
                onClick={() =>
                  setChurchLightbox({
                    images: [church.logoUrl!],
                    caption: `${church.name} — Profile Logo`,
                  })
                }
                className="-mt-12 shrink-0 rounded-full border-4 border-[#141821] bg-[#141821] shadow-xl transition hover:scale-105"
                title="Tap to view church photo"
              >
                <ChurchEmblem
                  color={church.primaryColor}
                  logoUrl={church.logoUrl}
                  alt={church.name}
                  size={68}
                />
              </button>
            ) : (
              <div className="-mt-12 shrink-0 rounded-full border-4 border-[#141821] bg-[#141821] shadow-xl">
                <ChurchEmblem
                  color={church.primaryColor}
                  logoUrl={church.logoUrl}
                  alt={church.name}
                  size={68}
                />
              </div>
            )}
            <div className="min-w-0 flex-1 pb-0.5">
              <p className="truncate text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {church.city || "Church Home"}
                {church.serviceSchedule ? ` • ${church.serviceSchedule}` : ""}
              </p>
              <h2 className="truncate text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                {church.name}
              </h2>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <div>
              <p className="text-xs font-bold text-white">
                Welcome back, <span className="text-[#e5b454]">{firstName}</span>!
              </p>
              {church.tagline && (
                <p className="mt-0.5 text-[11px] italic text-slate-400">
                  {church.tagline}
                </p>
              )}
            </div>
            <button
              onClick={() => onNavigate("qrid")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5b454]/35 bg-[#e5b454]/10 px-3 py-1.5 text-[11px] font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20"
            >
              Invite QR →
            </button>
          </div>
        </div>
      </div>

      {/* LIVE SERVICE BANNER ON DASHBOARD (Tap to watch live on Community Wall) */}
      {hasLiveSermons && liveSermon && (
        <button
          onClick={() => onNavigate("wall")}
          className="flex w-full items-center justify-between gap-3 rounded-3xl border-2 border-rose-500/60 bg-gradient-to-r from-rose-600/30 via-rose-500/15 to-[#141821] p-4 text-left shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <Radio className="h-3 w-3 animate-pulse" />
              LIVE
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">
                {liveSermon.title}
              </p>
              <p className="truncate text-[11px] text-rose-200/90">
                Speaker: {liveSermon.speaker} • Tap to watch now
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white">
            Watch →
          </span>
        </button>
      )}

      {/* PERSONAL & CHURCH POSTS DASHBOARD CARD (Every Account Sees Latest Posts Here; Full Wall Is Separate!) */}
      <div className="rounded-3xl border border-[#e5b454]/30 bg-[#141821] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e5b454]/15 text-[#e5b454]">
              <Newspaper className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Church Community Wall
              </h3>
              <p className="text-[10px] text-slate-400">
                {posts.filter((p) => p.status === "PUBLISHED").length} published post
                {posts.filter((p) => p.status === "PUBLISHED").length === 1 ? "" : "s"} • Separate scrollable feed
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("wall")}
            className="shrink-0 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-3.5 py-1.5 text-[11px] font-extrabold text-[#090b10] shadow transition hover:brightness-110"
          >
            Open Wall →
          </button>
        </div>

        {/* Latest 2 Posts Preview */}
        {(() => {
          const latestTwo = posts
            .filter((p) => p.status === "PUBLISHED")
            .slice(0, 2);
          if (latestTwo.length === 0) {
            return (
              <p className="rounded-2xl border border-dashed border-white/10 bg-[#0b0e15] px-3.5 py-4 text-center text-xs text-slate-400">
                No posts yet. Open the Church Community Wall to share the first update, testimony, or photo!
              </p>
            );
          }
          return (
            <div className="space-y-2">
              {latestTwo.map((post) => {
                const imgs =
                  post.imageUrls && post.imageUrls.length > 0
                    ? post.imageUrls
                    : post.imageUrl
                      ? [post.imageUrl]
                      : [];
                const activeRx = REACTION_TYPES.filter(
                  (r) => (post.reactions?.[r] || 0) > 0
                );
                return (
                  <button
                    key={post.id}
                    onClick={() => onNavigate("wall")}
                    className="flex w-full items-start gap-3 rounded-2xl border border-white/5 bg-[#0b0e15] p-3 text-left transition hover:border-[#e5b454]/40"
                  >
                    {post.authorAvatarUrl ? (
                      <img
                        src={post.authorAvatarUrl}
                        alt={post.authorName}
                        className="h-9 w-9 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-[#090b10]"
                        style={{ backgroundColor: church.primaryColor }}
                      >
                        {post.authorName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-extrabold text-white">
                          {post.authorName}
                        </p>
                        <span className="shrink-0 text-[10px] text-slate-500">
                          {formatDateTime(post.createdAt)}
                        </span>
                      </div>
                      {post.content && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-300">
                          {post.content}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center gap-3 text-[10px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          {activeRx.slice(0, 3).map((r) => (
                            <span key={r}>{REACTION_META[r].emoji}</span>
                          ))}
                          <span>{post.likeCount}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-3 w-3" />
                          {post.comments.length}
                        </span>
                        {imgs.length > 0 && (
                          <span className="text-[#e5b454]">
                            📷 {imgs.length} photo{imgs.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    </div>
                    {imgs[0] && (
                      <img
                        src={imgs[0]}
                        alt="Post preview"
                        className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* Quick Dashboard Shortcuts for Every Account */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            onClick={() => onNavigate("wall")}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#e5b454]/35 bg-[#e5b454]/10 py-2 text-xs font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20"
          >
            <Newspaper className="h-3.5 w-3.5" />
            Create Post / View All
          </button>
          {isMember && userId ? (
            <button
              onClick={() => onViewMemberProfile?.(userId)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b0e15] py-2 text-xs font-bold text-slate-200 hover:border-[#e5b454]/40"
            >
              <User className="h-3.5 w-3.5 text-[#e5b454]" />
              My Profile &amp; Posts
            </button>
          ) : (
            <button
              onClick={() => onNavigate("members")}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b0e15] py-2 text-xs font-bold text-slate-200 hover:border-[#e5b454]/40"
            >
              <Users className="h-3.5 w-3.5 text-[#e5b454]" />
              Browse Members
            </button>
          )}
        </div>
      </div>

      {churchLightbox && (
        <PhotoLightbox
          images={churchLightbox.images}
          caption={churchLightbox.caption}
          onClose={() => setChurchLightbox(null)}
        />
      )}

      {/* 4 Vibrant KPI Stat Cards (2x2 Grid) */}
      <div className="grid grid-cols-2 gap-3.5">
        <button
          onClick={() => onNavigate("members")}
          className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#b47d2a] to-[#8a5d1c] p-4 text-left text-white shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-100">Members</span>
            <Users className="h-5 w-5 text-amber-200" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight">
            {approvedMembers.length}
          </p>
        </button>

        <button
          onClick={() => onNavigate("groups")}
          className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#138754] to-[#0d613c] p-4 text-left text-white shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-100">Life Groups</span>
            <UsersRound className="h-5 w-5 text-emerald-200" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight">{groups.length}</p>
        </button>

        <button
          onClick={() => onNavigate("attendance")}
          className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#137c7e] to-[#0d585a] p-4 text-left text-white shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-teal-100">Attendance</span>
            <TrendingUp className="h-5 w-5 text-teal-200" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight">
            {latestAttendanceCount}
          </p>
        </button>

        <button
          onClick={() => onNavigate("members")}
          className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#b43043] to-[#821f2e] p-4 text-left text-white shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-100">New Believers</span>
            <Heart className="h-5 w-5 fill-rose-200 text-rose-200" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight">{newBelieversCount}</p>
        </button>
      </div>

      {/* Quick Action Pills: Attendance, Live/Recordings, Giving/Finances, Reports */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          onClick={() => onNavigate("sermons")}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-3 text-center transition hover:border-rose-400/50"
        >
          <PlayCircle className="h-5 w-5 text-rose-400" />
          <span className="text-[11px] font-bold text-slate-200">
            Live &amp; Recordings
          </span>
        </button>

        <button
          onClick={() => onNavigate("attendance")}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-3 text-center transition hover:border-[#e5b454]/40"
        >
          <ClipboardCheck className="h-5 w-5 text-teal-400" />
          <span className="text-[11px] font-bold text-slate-200">Attendance</span>
        </button>

        <button
          onClick={() => onNavigate("finances")}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-3 text-center transition hover:border-[#e5b454]/40"
        >
          <HeartHandshake className="h-5 w-5 text-[#e5b454]" />
          <span className="text-[11px] font-bold text-slate-200">
            {canManageFinance ? "Finances" : "Direct Giving"}
          </span>
        </button>

        <button
          onClick={() => onNavigate("reports")}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-3 text-center transition hover:border-[#e5b454]/40"
        >
          <BarChart3 className="h-5 w-5 text-emerald-400" />
          <span className="text-[11px] font-bold text-slate-200">Reports</span>
        </button>
      </div>

      {/* BIRTHDAY CELEBRANTS & PASTORAL FOLLOW-UP ALERTS */}
      {(upcomingBirthdays.length > 0 || (canAccessAdmin && followUpCandidates.length > 0)) && (
        <div className="space-y-3">
          {upcomingBirthdays.length > 0 && (
            <div className="rounded-3xl border border-[#e5b454]/30 bg-gradient-to-br from-[#231b0e] to-[#141821] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#e5b454]">
                  <Cake className="h-4 w-4" />
                  Upcoming Birthdays (Next 14 Days)
                </h3>
                <span className="rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#e5b454]">
                  {upcomingBirthdays.length} celebrant{upcomingBirthdays.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="space-y-2">
                {upcomingBirthdays.map(({ member, days, label }) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/5 bg-[#0b0e15]/80 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {member.fullName}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {label}
                        {member.lifeGroups[0] ? ` • ${member.lifeGroups[0].name}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          days === 0
                            ? "bg-[#e5b454] text-[#090b10]"
                            : "bg-white/10 text-[#e5b454]"
                        }`}
                      >
                        {days === 0
                          ? "Today!"
                          : days === 1
                            ? "Tomorrow"
                            : `In ${days}d`}
                      </span>
                      {member.phone && (
                        <a
                          href={`tel:${member.phone}`}
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:border-[#e5b454]/50 hover:text-[#e5b454]"
                          title={`Call ${member.fullName}`}
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {canAccessAdmin && followUpCandidates.length > 0 && (
            <div className="rounded-3xl border border-rose-500/30 bg-gradient-to-br from-[#241218] to-[#141821] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                  <AlertCircle className="h-4 w-4" />
                  {lastTwoDates.length >= 2
                    ? "Follow-Up Alert (Missed Last 2+ Services)"
                    : "New Believer Follow-Up Alert"}
                </h3>
                <button
                  onClick={() => onNavigate("members")}
                  className="text-[11px] font-bold text-rose-300 hover:underline"
                >
                  Open Directory →
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                {lastTwoDates.length >= 2
                  ? `Reach out and pray for these members who missed ${lastTwoDates[1]} and ${lastTwoDates[0]}.`
                  : "Welcome and check in on these New Believers & First Timers."}
              </p>
              <div className="space-y-2">
                {followUpCandidates.map((m) => {
                  const leader = m.invitedByMembershipId
                    ? memberById.get(m.invitedByMembershipId)
                    : null;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/5 bg-[#0b0e15]/80 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-white">
                            {m.fullName}
                          </p>
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[9px] font-extrabold text-rose-300">
                            {STATUS_LABELS[m.memberStatus] || m.memberStatus}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {leader ? `Leader: ${leader.fullName}` : "Church Direct"}
                          {m.phone ? ` • ${m.phone}` : ""}
                        </p>
                      </div>
                      {m.phone ? (
                        <a
                          href={`tel:${m.phone}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-500/20 px-2.5 py-1.5 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/30"
                        >
                          <Phone className="h-3 w-3" />
                          Call
                        </a>
                      ) : (
                        <button
                          onClick={() => onNavigate("members")}
                          className="shrink-0 rounded-xl border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-slate-300 hover:border-rose-400/50"
                        >
                          View
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CHURCH VISION, MISSION, GOALS & CORE VALUES */}
      {(hasIdentity || canManageChurch) && (
        <div className="rounded-3xl border border-[#e5b454]/25 bg-[#141821] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Compass className="h-4 w-4 text-[#e5b454]" />
              Our Vision, Mission &amp; Core Values
            </h3>
            {canManageChurch && (
              <Link
                href={`/c/${church.slug}/admin`}
                className="text-[11px] font-bold text-[#e5b454] hover:underline"
              >
                {hasIdentity ? "Edit" : "+ Add Vision & Mission"}
              </Link>
            )}
          </div>

          {!hasIdentity ? (
            <p className="text-xs text-slate-400">
              Add your church&apos;s Vision, Mission, Annual Goal, and Core Values in Church Settings so every member sees it here on the Home Dashboard.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {church.vision && (
                <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-3.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5b454]">
                    Vision
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {church.vision}
                  </p>
                </div>
              )}
              {church.mission && (
                <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-3.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                    Mission
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {church.mission}
                  </p>
                </div>
              )}
              {church.churchGoal && (
                <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-3.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                    Church Goal
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {church.churchGoal}
                  </p>
                </div>
              )}
              {church.coreValues && (
                <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-3.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-purple-400">
                    Core Values
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {church.coreValues}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Church Goals & Ministry Plans Snapshot */}
      {activeGoals.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Target className="h-4 w-4 text-[#e5b454]" />
              Church Goals &amp; Plans
            </h3>
            <button
              onClick={() => onNavigate("events")}
              className="text-xs font-semibold text-[#e5b454] hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-2.5">
            {activeGoals.map((g) => (
              <button
                key={g.id}
                onClick={() => onNavigate("events")}
                className="w-full rounded-2xl border border-white/10 bg-[#141821] p-3.5 text-left hover:border-[#e5b454]/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-white">{g.title}</p>
                  <span className="shrink-0 font-mono text-xs font-extrabold text-[#e5b454]">
                    {g.progressPercent}%
                  </span>
                </div>
                {g.goalTarget && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    Goal: {g.goalTarget}
                  </p>
                )}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#0b0e15]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#b88428] to-[#f0c76e]"
                    style={{ width: `${g.progressPercent}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Today's / Upcoming Schedule */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Upcoming Schedule</h3>
          <button
            onClick={() => onNavigate("events")}
            className="text-xs font-semibold text-[#e5b454] hover:underline"
          >
            View All
          </button>
        </div>

        {upcomingEvents.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#141821] p-5 text-center text-xs text-slate-400">
            No upcoming church events scheduled yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {upcomingEvents.map((ev) => {
              const d = new Date(ev.startAt);
              const day = d.getDate();
              const month = d
                .toLocaleString("en-US", { month: "short" })
                .toUpperCase();
              const time = d.toLocaleTimeString("en-PH", {
                hour: "numeric",
                minute: "2-digit",
              });
              return (
                <button
                  key={ev.id}
                  onClick={() => onNavigate("events")}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-[#141821] p-3.5 text-left transition hover:border-[#e5b454]/40"
                >
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#e5b454]/15 text-[#e5b454]">
                    <span className="text-base font-extrabold leading-none">{day}</span>
                    <span className="mt-0.5 text-[10px] font-bold">{month}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">{ev.title}</p>
                    <p className="truncate text-xs text-slate-400">
                      {time} • {ev.location || church.name}
                    </p>
                  </div>
                  <Calendar className="h-4 w-4 shrink-0 text-slate-500" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isMember && (
        <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#141821] px-4 py-3 text-xs">
          <span className="flex items-center gap-2 text-slate-300">
            <Sparkles className="h-4 w-4 text-[#e5b454]" />
            Share your Leader/Church Invite QR to grow your Life Group!
          </span>
          <button
            onClick={() => onNavigate("qrid")}
            className="shrink-0 font-extrabold text-[#e5b454] hover:underline"
          >
            Open QR →
          </button>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Camera,
  ClipboardCheck,
  Clock,
  Crown,
  HandHeart,
  HeartHandshake,
  Home,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquarePlus,
  Newspaper,
  PlayCircle,
  QrCode,
  Settings,
  UserPlus,
  Users,
  UsersRound,
  Video,
} from "lucide-react";
import { compressImageFile } from "@/lib/image-compress";
import {
  getPlan,
  getSubscriptionLifecycle,
  normalizePlanTier,
} from "@/lib/plans";
import { formatDate } from "@/lib/format";
import { ChurchEmblem } from "./ChurchEmblem";
import { DashboardView } from "./church-app/DashboardView";
import { ChurchFeedSection } from "./church-app/ChurchFeedSection";
import { MembersView } from "./church-app/MembersView";
import { LifeGroupsView } from "./church-app/LifeGroupsView";
import { AttendanceView } from "./church-app/AttendanceView";
import { EventsView } from "./church-app/EventsView";
import { FinancesView } from "./church-app/FinancesView";
import { ReportsView } from "./church-app/ReportsView";
import { MoreView } from "./church-app/MoreView";
import { BillingView } from "./church-app/BillingView";
import { UpgradeGateCard } from "./church-app/UpgradeGateCard";
import { SubscriptionLockedScreen } from "./church-app/SubscriptionLockedScreen";
import { AccountStatusScreen } from "./church-app/AccountStatusScreen";
import { SermonsView } from "./church-app/SermonsView";
import { BookingsView } from "./church-app/BookingsView";
import { FeatureRequestView } from "./church-app/FeatureRequestView";
import { RosterView } from "./church-app/RosterView";
import { CertificatesView } from "./church-app/CertificatesView";
import { MessagesView } from "./church-app/MessagesView";
import { VideoCallsView } from "./church-app/VideoCallsView";
import { InstallAppBanner } from "./church-app/InstallAppBanner";
import {
  ActiveOutgoingCall,
  IncomingCallOverlay,
} from "./church-app/IncomingCallOverlay";
import {
  AnnouncementItem,
  AppScreen,
  AttendanceItem,
  ChatRoomItem,
  ChurchInfo,
  ChurchPostItem,
  ChurchSermonItem,
  DevotionalItem,
  DonationItem,
  EventItem,
  ExpenseItem,
  FeatureRequestItem,
  GivingChannelItem,
  GivingFundItem,
  LifeGroupItem,
  MemberItem,
  MemberWarningItem,
  PastoralBookingItem,
  Permissions,
  PlatformPaymentSettings,
  PrayerItem,
  ServiceRosterItem,
  SubscriptionRecordItem,
  VideoMeetingItem,
} from "./church-app/types";

interface ChurchPortalClientProps {
  church: ChurchInfo;
  user: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
    coverUrl?: string | null;
  } | null;
  refLeaderId?: string | null;
  isPlatformAdmin?: boolean;
  membership: {
    id: string;
    role: string;
    memberStatus: string;
    familyName: string | null;
    qrToken: string;
    joinedAt: string;
  } | null;
  permissions: Permissions;
  initialMembers: MemberItem[];
  initialGroups: LifeGroupItem[];
  initialAttendance: AttendanceItem[];
  initialEvents: EventItem[];
  initialChannels: GivingChannelItem[];
  initialFunds: GivingFundItem[];
  initialDonations: DonationItem[];
  initialExpenses: ExpenseItem[];
  initialAnnouncements: AnnouncementItem[];
  initialPrayers: PrayerItem[];
  initialDevotionals: DevotionalItem[];
  initialSubscriptions: SubscriptionRecordItem[];
  platformSettings: PlatformPaymentSettings;
  initialSermons: ChurchSermonItem[];
  initialBookings: PastoralBookingItem[];
  initialFeatureRequests: FeatureRequestItem[];
  initialRosters: ServiceRosterItem[];
  initialPosts: ChurchPostItem[];
  initialWarnings: MemberWarningItem[];
  initialChatRooms: ChatRoomItem[];
  initialMeetings: VideoMeetingItem[];
}

export function ChurchPortalClient({
  church: initialChurch,
  user: initialUser,
  refLeaderId = null,
  isPlatformAdmin = false,
  membership: initialMembership,
  permissions,
  initialMembers,
  initialGroups,
  initialAttendance,
  initialEvents,
  initialChannels,
  initialFunds,
  initialDonations,
  initialExpenses,
  initialAnnouncements,
  initialPrayers,
  initialDevotionals,
  initialSubscriptions,
  platformSettings,
  initialSermons,
  initialBookings,
  initialFeatureRequests,
  initialRosters,
  initialPosts,
  initialWarnings,
  initialChatRooms,
  initialMeetings,
}: ChurchPortalClientProps) {
  const router = useRouter();
  const [church, setChurch] = useState(initialChurch);
  const [user, setUser] = useState(initialUser);
  const [screen, setScreen] = useState<AppScreen>("home");
  const [membersInitialFilter, setMembersInitialFilter] = useState<
    "ALL" | "PENDING"
  >("ALL");
  const [membership, setMembership] = useState(initialMembership);
  const [joining, setJoining] = useState(false);
  const [uploadingPendingMedia, setUploadingPendingMedia] = useState<
    "avatar" | "cover" | null
  >(null);

  const [members, setMembers] = useState(initialMembers);
  const [groups, setGroups] = useState(initialGroups);
  const [attendance, setAttendance] = useState(initialAttendance);
  const [events, setEvents] = useState(initialEvents);
  const [donations, setDonations] = useState(initialDonations);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [prayers, setPrayers] = useState(initialPrayers);
  const [devotionals, setDevotionals] = useState(initialDevotionals);
  const [subscriptions, setSubscriptions] = useState(initialSubscriptions);
  const [sermons, setSermons] = useState(initialSermons);
  const [bookings, setBookings] = useState(initialBookings);
  const [featureRequests, setFeatureRequests] = useState(initialFeatureRequests);
  const [rosters, setRosters] = useState(initialRosters);
  const [posts, setPosts] = useState(initialPosts);
  const [warnings, setWarnings] = useState(initialWarnings);
  const [chatTargetUserId, setChatTargetUserId] = useState<string | null>(null);
  const [profileTargetUserId, setProfileTargetUserId] = useState<string | null>(
    null
  );
  const [meetings, setMeetings] = useState(initialMeetings);
  const [quickVideoRoom, setQuickVideoRoom] = useState<{
    roomCode: string;
    title: string;
    audioOnly?: boolean;
  } | null>(null);
  const [outgoingCall, setOutgoingCall] = useState<ActiveOutgoingCall | null>(
    null
  );

  const planTier = normalizePlanTier(church.planTier);
  const activePlan = getPlan(planTier);
  const hasLiveSermons =
    planTier === "ADVANCE" ||
    planTier === "PRO" ||
    church.customModules.sermonsHub;
  const hasActiveLive = sermons.some((s) => s.isLive);
  const lifecycle = getSubscriptionLifecycle(church.planExpiresAt);

  function handlePlanUpdated(updated: {
    mode: "ACTIVATED" | "PENDING_APPROVAL";
    planTier: string;
    billingCycle: string;
    planExpiresAt: string | null;
    isVerified: boolean;
    record: SubscriptionRecordItem;
  }) {
    if (updated.mode === "ACTIVATED") {
      setChurch((prev) => ({
        ...prev,
        planTier: updated.planTier,
        billingCycle: updated.billingCycle,
        planExpiresAt: updated.planExpiresAt,
        isVerified: updated.isVerified,
      }));
      setSubscriptions((prev) => [
        updated.record,
        ...prev.map((s) =>
          s.status === "ACTIVE" ? { ...s, status: "SUPERSEDED" } : s
        ),
      ]);
    } else {
      setSubscriptions((prev) => [updated.record, ...prev]);
    }
  }

  function handleUserMediaChange(media: {
    avatarUrl?: string | null;
    coverUrl?: string | null;
    fullName?: string;
  }) {
    setUser((prev) => (prev ? { ...prev, ...media } : prev));
    if (membership) {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === membership.id
            ? {
                ...m,
                ...(media.fullName !== undefined
                  ? { fullName: media.fullName }
                  : {}),
                ...(media.avatarUrl !== undefined
                  ? { avatarUrl: media.avatarUrl }
                  : {}),
                ...(media.coverUrl !== undefined
                  ? { coverUrl: media.coverUrl }
                  : {}),
              }
            : m
        )
      );
    }
  }

  async function handleAcknowledgeWarning(warningId: string) {
    const res = await fetch(`/api/churches/${church.slug}/warnings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ warningId }),
    });
    if (res.ok) {
      setWarnings((prev) =>
        prev.map((w) =>
          w.id === warningId
            ? { ...w, acknowledgedAt: new Date().toISOString() }
            : w
        )
      );
    }
  }

  async function handlePendingOwnMedia(
    kind: "avatar" | "cover",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingPendingMedia(kind);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: kind === "cover" ? 1100 : 320,
        maxHeight: kind === "cover" ? 460 : 320,
        quality: kind === "cover" ? 0.78 : 0.82,
      });
      const payload =
        kind === "cover" ? { coverUrl: compressed } : { avatarUrl: compressed };
      const res = await fetch("/api/auth/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) handleUserMediaChange(payload);
    } finally {
      setUploadingPendingMedia(null);
    }
  }

  // PENDING PASTOR APPROVAL SCREEN (For newly registered members via Church Invite QR)
  if (
    membership &&
    membership.memberStatus === "PENDING_APPROVAL" &&
    membership.role === "MEMBER" &&
    !isPlatformAdmin
  ) {
    return (
      <div className="min-h-screen bg-[#090b10] px-4 py-8 text-slate-100">
        <div className="mx-auto max-w-lg space-y-5">
          <InstallAppBanner churchName={church.name} />
          {/* Church Facebook-Style Cover & Logo */}
          <div className="overflow-hidden rounded-3xl border border-[#e5b454]/35 bg-[#141821] shadow-2xl">
            <div className="relative h-36 w-full bg-gradient-to-br from-[#2b2113] via-[#1b1610] to-[#11151f]">
              {church.bannerUrl && (
                <img
                  src={church.bannerUrl}
                  alt={church.name}
                  className="h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#141821] via-[#141821]/30 to-transparent" />
            </div>

            <div className="px-6 pb-6 pt-2 text-center">
              <div className="mx-auto -mt-12 inline-flex rounded-full border-4 border-[#141821] bg-[#141821] shadow-xl">
                <ChurchEmblem
                  color={church.primaryColor}
                  logoUrl={church.logoUrl}
                  alt={church.name}
                  size={68}
                />
              </div>
              <h1 className="mt-2 text-xl font-extrabold text-white">
                {church.name}
              </h1>
              {church.city && (
                <p className="text-xs text-slate-400">{church.city}</p>
              )}

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1.5 text-xs font-extrabold text-amber-300">
                <Clock className="h-4 w-4" />
                Waiting for Pastor Approval
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Welcome, <strong className="text-white">{user?.fullName}</strong>! Your account request for{" "}
                <strong className="text-[#e5b454]">{church.name}</strong> has been received. Once your Senior Pastor or Church Admin approves your account and designates your ministry role, you will have full access!
              </p>
            </div>
          </div>

          {/* While waiting, let them set up their Facebook-Style Profile Pic & Cover Photo! */}
          {user && (
            <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821]">
              <div className="relative h-28 w-full bg-gradient-to-r from-[#2c2111] via-[#1c1710] to-[#111520]">
                {user.coverUrl && (
                  <img
                    src={user.coverUrl}
                    alt="Your cover"
                    className="h-full w-full object-cover"
                  />
                )}
                <label className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-black/60 px-2.5 py-1.5 text-[10px] font-bold text-white backdrop-blur-md hover:border-[#e5b454]">
                  {uploadingPendingMedia === "cover" ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[#e5b454]" />
                  ) : (
                    <Camera className="h-3 w-3 text-[#e5b454]" />
                  )}
                  Upload Cover Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePendingOwnMedia("cover", e)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="flex items-end justify-between gap-3 px-5 pb-5 pt-2">
                <div className="flex items-end gap-3">
                  <div className="relative -mt-10 shrink-0">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.fullName}
                        className="h-16 w-16 rounded-full border-4 border-[#141821] object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#141821] text-lg font-extrabold text-[#090b10]"
                        style={{ backgroundColor: church.primaryColor }}
                      >
                        {user.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <label className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border-2 border-[#141821] bg-[#e5b454] text-[#090b10]">
                      {uploadingPendingMedia === "avatar" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Camera className="h-3 w-3" />
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePendingOwnMedia("avatar", e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="pb-0.5">
                    <p className="text-sm font-extrabold text-white">
                      {user.fullName}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Set your Profile Pic &amp; Cover Photo while waiting
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <button
              onClick={() => router.refresh()}
              className="flex-1 rounded-2xl bg-[#e5b454] py-3 text-xs font-extrabold text-[#090b10]"
            >
              Check Approval Status
            </button>
            <button
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                router.push("/auth");
                router.refresh();
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-[#141821] px-4 py-3 text-xs font-bold text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // FREEZE / ARCHIVE CHECK: Immediate pause with data preserved
  if (church.accountStatus === "FROZEN" || church.accountStatus === "ARCHIVED") {
    return (
      <AccountStatusScreen
        church={church}
        user={user}
        canManageChurch={permissions.canManageChurch}
        isPlatformAdmin={isPlatformAdmin}
      />
    );
  }

  // OPTION A FULL LOCK: Block church workspace once grace period expires
  if (lifecycle.isLocked) {
    return (
      <SubscriptionLockedScreen
        church={church}
        lifecycle={lifecycle}
        user={user}
        canManageChurch={permissions.canManageChurch}
        isPlatformAdmin={isPlatformAdmin}
        usage={{
          members: members.length,
          lifeGroups: groups.length,
          givingChannels: initialChannels.length,
        }}
        history={subscriptions}
        platformSettings={platformSettings}
        onPlanUpdated={handlePlanUpdated}
      />
    );
  }

  const latestDate =
    attendance.length > 0
      ? [...attendance].sort((a, b) => b.serviceDate.localeCompare(a.serviceDate))[0]
          .serviceDate
      : null;
  const latestAttendanceCount = latestDate
    ? attendance.filter(
        (a) =>
          a.serviceDate === latestDate &&
          (a.status === "PRESENT" || a.status === "LATE")
      ).length
    : 0;

  async function handleJoinChurch() {
    if (!user) {
      const regUrl = `/auth?mode=register&church=${encodeURIComponent(
        church.slug
      )}${refLeaderId ? `&ref=${encodeURIComponent(refLeaderId)}` : ""}&next=${encodeURIComponent(
        `/c/${church.slug}`
      )}`;
      router.push(regUrl);
      return;
    }
    setJoining(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberStatus: "ACTIVE",
          ...(refLeaderId ? { invitedByMembershipId: refLeaderId } : {}),
        }),
      });
      const data = await res.json();
      if (res.ok && data.membership) {
        setMembership(data.membership);
        router.refresh();
      }
    } finally {
      setJoining(false);
    }
  }

  const desktopNavItems: Array<{
    id: AppScreen;
    label: string;
    icon: typeof Home;
    badge?: string;
  }> = [
    { id: "home", label: "Dashboard", icon: Home },
    {
      id: "wall",
      label: "Community Wall",
      icon: Newspaper,
      badge:
        posts.filter((p) => p.status === "PUBLISHED").length > 0
          ? String(posts.filter((p) => p.status === "PUBLISHED").length)
          : undefined,
    },
    ...(membership
      ? [
          {
            id: "messages" as AppScreen,
            label: "Messages & Groups",
            icon: MessageCircle,
          },
          {
            id: "video" as AppScreen,
            label: "Video Calls",
            icon: Video,
            badge: meetings.some((m) => m.isActive) ? "OPEN" : undefined,
          },
        ]
      : []),
    { id: "members", label: "Members", icon: Users },
    { id: "groups", label: "Life Groups", icon: UsersRound },
    {
      id: "attendance",
      label: "Attendance",
      icon: ClipboardCheck,
      badge: activePlan.features.attendance ? undefined : "ADV",
    },
    { id: "events", label: "Events & Goals", icon: Calendar },
    { id: "roster", label: "Service Roster", icon: CalendarDays },
    {
      id: "sermons",
      label: "Live & Recordings",
      icon: PlayCircle,
      badge: hasActiveLive ? "LIVE" : hasLiveSermons ? undefined : "ADV",
    },
    {
      id: "finances",
      label: permissions.canManageFinance ? "Finances" : "Direct Giving",
      icon: HeartHandshake,
    },
    {
      id: "reports",
      label: "Reports",
      icon: BarChart3,
      badge: activePlan.features.reports ? undefined : "PRO",
    },
    { id: "announcements", label: "Announcements", icon: Bell },
    { id: "prayers", label: "Prayer Wall", icon: HandHeart },
    {
      id: "devotionals",
      label: "Bible Reading",
      icon: BookOpen,
      badge: activePlan.features.devotionals ? undefined : "ADV",
    },
    { id: "qrid", label: "Church Invite QR", icon: QrCode },
    ...(church.customModules.pastoralBooking
      ? [
          {
            id: "bookings" as AppScreen,
            label: "Pastoral Booking",
            icon: CalendarCheck,
            badge: "ADD-ON",
          },
        ]
      : []),
    ...(permissions.canAccessAdmin
      ? [
          {
            id: "certificates" as AppScreen,
            label: "Certificates",
            icon: Award,
          },
          {
            id: "requests" as AppScreen,
            label: "Custom Add-Ons",
            icon: MessageSquarePlus,
          },
        ]
      : []),
  ];

  const mobileBottomNav: Array<{ id: AppScreen; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "wall", label: "Wall", icon: Newspaper },
    { id: "members", label: "Members", icon: Users },
    { id: "groups", label: "Groups", icon: UsersRound },
    { id: "more", label: "More", icon: Menu },
  ];

  const isMoreSubScreen =
    screen === "more" ||
    screen === "events" ||
    screen === "attendance" ||
    screen === "finances" ||
    screen === "reports" ||
    screen === "announcements" ||
    screen === "prayers" ||
    screen === "devotionals" ||
    screen === "qrid" ||
    screen === "billing" ||
    screen === "security" ||
    screen === "sermons" ||
    screen === "bookings" ||
    screen === "requests" ||
    screen === "roster" ||
    screen === "certificates" ||
    screen === "messages" ||
    screen === "video";

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-6xl">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-[#0d1017] p-4 lg:flex">
          <Link href="/" className="mb-6 flex items-center gap-3 px-2">
            <ChurchEmblem
              color={church.primaryColor}
              logoUrl={church.logoUrl}
              alt={church.name}
              size={38}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold uppercase tracking-wide text-white">
                {church.name}
              </p>
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#e5b454]">
                {planTier} PLAN{planTier !== "BASIC" ? ` • ${church.billingCycle}` : " • FREE"}
              </p>
            </div>
          </Link>

          <nav className="flex-1 space-y-1">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setScreen(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#e5b454] text-[#090b10]"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                        active
                          ? "bg-[#090b10] text-[#e5b454]"
                          : "bg-[#e5b454]/15 text-[#e5b454]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
            <button
              onClick={() => setScreen("billing")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
                screen === "billing"
                  ? "bg-gradient-to-r from-[#f0c76e] to-[#d49a35] text-[#090b10]"
                  : "border border-[#e5b454]/35 bg-[#e5b454]/10 text-[#e5b454] hover:bg-[#e5b454]/20"
              }`}
            >
              <span className="flex items-center gap-2">
                <Crown className="h-4 w-4" />
                Plan &amp; Upgrade
              </span>
              <span className="text-[10px]">
                -{platformSettings.yearlyDiscountPercent}% YR
              </span>
            </button>

            {membership && (
              <Link
                href={`/c/${church.slug}/admin`}
                className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-2.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/40"
              >
                <Settings className="h-4 w-4 text-[#e5b454]" />
                {permissions.isOwner
                  ? "Church Settings & Branding"
                  : "Church Info & Branding"}
              </Link>
            )}
            <Link
              href="/"
              className="block text-center text-[11px] font-semibold text-slate-500 hover:text-slate-300"
            >
              ← Switch Church (ChurchOne Hub)
            </Link>
          </div>
        </aside>

        {/* Main App Column */}
        <div className="flex flex-1 flex-col pb-24 lg:pb-10">
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090b10]/90 backdrop-blur-md">
            <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
              <button
                onClick={() => setScreen("home")}
                className="flex items-center gap-2.5 text-left"
              >
                <ChurchEmblem
                  color={church.primaryColor}
                  logoUrl={church.logoUrl}
                  alt={church.name}
                  size={32}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold uppercase tracking-wide text-white">
                    {church.name}
                  </p>
                  <p className="truncate text-[10px] text-slate-400">
                    /c/{church.slug} •{" "}
                    <span className="font-bold text-[#e5b454]">{planTier}</span>
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2">
                {membership && (
                  <>
                    <button
                      onClick={() => setScreen("video")}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                        screen === "video"
                          ? "border-emerald-400 bg-emerald-500 text-[#090b10]"
                          : "border-white/15 bg-[#141821] text-slate-200 hover:border-emerald-400/60 hover:text-emerald-400"
                      }`}
                      title="Online Video Calls & Life Group Meetings"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setScreen("messages")}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                        screen === "messages"
                          ? "border-[#e5b454] bg-[#e5b454] text-[#090b10]"
                          : "border-white/15 bg-[#141821] text-slate-200 hover:border-[#e5b454]/60 hover:text-[#e5b454]"
                      }`}
                      title="Church Messages & Group Chats"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </button>
                  </>
                )}

                <button
                  onClick={() => setScreen("billing")}
                  className="hidden items-center gap-1 rounded-xl border border-[#e5b454]/30 bg-[#e5b454]/10 px-2.5 py-1.5 text-[11px] font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20 sm:inline-flex"
                >
                  <Crown className="h-3.5 w-3.5" />
                  {planTier === "PRO" ? "Pro" : "Upgrade"}
                </button>

                {!user ? (
                  <Link
                    href={`/auth?next=/c/${church.slug}`}
                    className="rounded-xl bg-[#e5b454] px-3.5 py-1.5 text-xs font-extrabold text-[#090b10]"
                  >
                    Sign In
                  </Link>
                ) : !membership ? (
                  <button
                    onClick={handleJoinChurch}
                    disabled={joining}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
                  >
                    {joining ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" />
                    )}
                    Join Church
                  </button>
                ) : (
                  <button
                    onClick={() => setScreen("more")}
                    className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 text-xs font-extrabold text-[#090b10]"
                    style={{
                      backgroundColor: church.primaryColor,
                      borderColor: "rgba(255,255,255,0.2)",
                    }}
                    title={user.fullName}
                  >
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.fullName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      user.fullName.slice(0, 2).toUpperCase()
                    )}
                  </button>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5">
            <InstallAppBanner churchName={church.name} />
            {(lifecycle.state === "EXPIRING_SOON" ||
              lifecycle.state === "GRACE_PERIOD") &&
              screen !== "billing" && (
                <div
                  className={`mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-4 py-3 text-xs ${
                    lifecycle.state === "GRACE_PERIOD"
                      ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                      : "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        lifecycle.state === "GRACE_PERIOD"
                          ? "text-rose-400"
                          : "text-amber-400"
                      }`}
                    />
                    <div>
                      <p className="font-extrabold text-white">
                        {lifecycle.state === "GRACE_PERIOD"
                          ? `Subscription Expired — ${lifecycle.graceDaysLeft} day${
                              lifecycle.graceDaysLeft === 1 ? "" : "s"
                            } left before workspace locks`
                          : `${planTier} Plan expires in ${lifecycle.daysRemaining} day${
                              lifecycle.daysRemaining === 1 ? "" : "s"
                            }`}
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        {lifecycle.state === "GRACE_PERIOD"
                          ? "Renew now so your church app stays online without interruption."
                          : `Expiry date: ${
                              lifecycle.expiresAtIso
                                ? formatDate(lifecycle.expiresAtIso)
                                : "soon"
                            }. Renew early or save 30% on Yearly!`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setScreen("billing")}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-[11px] font-extrabold ${
                      lifecycle.state === "GRACE_PERIOD"
                        ? "bg-rose-500 text-white hover:bg-rose-400"
                        : "bg-[#e5b454] text-[#090b10] hover:brightness-110"
                    }`}
                  >
                    Renew Now
                  </button>
                </div>
              )}

            {screen === "home" && (
              <DashboardView
                church={church}
                userId={user?.id ?? null}
                userName={user?.fullName || "Guest"}
                userAvatarUrl={user?.avatarUrl ?? null}
                isSignedIn={Boolean(user)}
                isMember={Boolean(membership)}
                refLeaderId={refLeaderId}
                canAccessAdmin={permissions.canAccessAdmin}
                canManageChurch={permissions.canManageChurch}
                canManageFinance={permissions.canManageFinance}
                canPostLive={permissions.canPostAnnouncement}
                hasLiveSermons={hasLiveSermons}
                members={members}
                groups={groups}
                attendance={attendance}
                events={events}
                sermons={sermons}
                posts={posts}
                myWarnings={
                  membership
                    ? warnings.filter((w) => w.membershipId === membership.id)
                    : []
                }
                latestAttendanceCount={latestAttendanceCount}
                onNavigate={(next) => {
                  if (next === "members") setMembersInitialFilter("ALL");
                  setScreen(next);
                }}
                onOpenPendingApprovals={() => {
                  setMembersInitialFilter("PENDING");
                  setScreen("members");
                }}
                onBannerUpdated={(bannerUrl) =>
                  setChurch((prev) => ({ ...prev, bannerUrl }))
                }
                onPostsChange={setPosts}
                onLiveSermonCreated={(created) =>
                  setSermons((prev) => [created, ...prev])
                }
                onAcknowledgeWarning={handleAcknowledgeWarning}
                onViewMemberProfile={(targetUserId) => {
                  setMembersInitialFilter("ALL");
                  setProfileTargetUserId(targetUserId);
                  setScreen("members");
                }}
              />
            )}

            {screen === "wall" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141821] px-4 py-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
                      <Newspaper className="h-4 w-4 text-[#e5b454]" />
                      Church Community Wall
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Scroll posts, testimonies, multi-photos &amp; live updates from {church.name}
                    </p>
                  </div>
                  <button
                    onClick={() => setScreen("home")}
                    className="shrink-0 rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:border-[#e5b454]/50 hover:text-[#e5b454]"
                  >
                    ← Dashboard
                  </button>
                </div>

                <ChurchFeedSection
                  churchSlug={church.slug}
                  churchName={church.name}
                  primaryColor={church.primaryColor}
                  currentUserId={user?.id ?? null}
                  currentUserName={user?.fullName || "Guest"}
                  currentUserAvatar={user?.avatarUrl ?? null}
                  isMember={Boolean(membership)}
                  canModerate={permissions.canAccessAdmin}
                  canGoLive={permissions.canPostAnnouncement}
                  hasLiveSermons={hasLiveSermons}
                  liveSermon={sermons.find((s) => s.isLive) || null}
                  posts={posts}
                  onPostsChange={setPosts}
                  onLiveSermonCreated={(created) =>
                    setSermons((prev) => [created, ...prev])
                  }
                  onNavigate={(next) => {
                    if (next === "members") setMembersInitialFilter("ALL");
                    setScreen(next);
                  }}
                  onViewMemberProfile={(targetUserId) => {
                    setMembersInitialFilter("ALL");
                    setProfileTargetUserId(targetUserId);
                    setScreen("members");
                  }}
                />
              </div>
            )}

            {screen === "messages" && membership && (
              <MessagesView
                churchSlug={church.slug}
                primaryColor={church.primaryColor}
                currentUserId={user?.id ?? null}
                canModerate={permissions.canAccessAdmin}
                members={members}
                initialRooms={initialChatRooms}
                initialTargetUserId={chatTargetUserId}
                onClearTargetUser={() => setChatTargetUserId(null)}
                onStartRingingCall={(call, room) => {
                  setOutgoingCall(call);
                  setQuickVideoRoom(room);
                  setScreen("video");
                }}
              />
            )}

            {screen === "video" && membership && (
              <VideoCallsView
                churchSlug={church.slug}
                churchName={church.name}
                currentUserId={user?.id ?? null}
                currentUserName={user?.fullName || "Church Member"}
                canModerate={permissions.canAccessAdmin}
                meetings={meetings}
                quickJoinRoom={quickVideoRoom}
                onClearQuickJoin={() => setQuickVideoRoom(null)}
                onMeetingsChange={setMeetings}
              />
            )}

            {screen === "members" && (
              <MembersView
                churchSlug={church.slug}
                members={members}
                groups={groups}
                warnings={warnings}
                posts={posts}
                currentMembershipId={membership?.id ?? null}
                currentRole={membership?.role ?? null}
                canManage={permissions.canAccessAdmin}
                initialFilter={membersInitialFilter}
                initialSelectedUserId={profileTargetUserId}
                onClearInitialSelectedUser={() => setProfileTargetUserId(null)}
                onMembersChange={setMembers}
                onWarningsChange={setWarnings}
                onStartDirectMessage={(targetUserId) => {
                  setChatTargetUserId(targetUserId);
                  setScreen("messages");
                }}
                onOwnMediaUpdated={handleUserMediaChange}
              />
            )}

            {screen === "groups" && (
              <LifeGroupsView
                churchSlug={church.slug}
                groups={groups}
                members={members}
                currentMembershipId={membership?.id ?? null}
                canManage={permissions.canAccessAdmin}
                onGroupsChange={setGroups}
                onStartGroupVideoCall={(room) => {
                  setQuickVideoRoom(room);
                  setScreen("video");
                }}
              />
            )}

            {screen === "attendance" &&
              (activePlan.features.attendance ? (
                <AttendanceView
                  churchSlug={church.slug}
                  members={members}
                  records={attendance}
                  canManage={permissions.canTrackAttendance}
                  canAssignMonitors={
                    permissions.isOwner || membership?.role === "ADMIN"
                  }
                  onRecordsChange={setAttendance}
                  onMembersChange={setMembers}
                />
              ) : (
                <UpgradeGateCard
                  requiredTier="ADVANCE"
                  featureTitle="Live Attendance Tracking"
                  description="Track Sunday Service, Youth, Kids, and Life Group attendance with 1-tap Present/Absent status and Adults/Youth/Kids breakdowns."
                  onUpgradeClick={() => setScreen("billing")}
                />
              ))}

            {screen === "events" && (
              <EventsView
                churchSlug={church.slug}
                events={events}
                canManage={permissions.canPostAnnouncement}
                isMember={Boolean(membership)}
                onEventsChange={setEvents}
              />
            )}

            {screen === "finances" && (
              <FinancesView
                church={church}
                userName={user?.fullName || "Church Donor"}
                canManageFinance={permissions.canManageFinance}
                isOwner={permissions.isOwner}
                channels={initialChannels}
                funds={initialFunds}
                donations={donations}
                expenses={expenses}
                onDonationsChange={setDonations}
                onExpensesChange={setExpenses}
                onFinanceLockChange={(hasPassword) =>
                  setChurch((prev) => ({
                    ...prev,
                    hasFinancePassword: hasPassword,
                  }))
                }
              />
            )}

            {screen === "reports" &&
              (activePlan.features.reports ? (
                <ReportsView
                  church={church}
                  churchSlug={church.slug}
                  members={members}
                  groups={groups}
                  records={attendance}
                  donations={donations}
                  expenses={expenses}
                  canManageChurch={permissions.canManageChurch}
                  canManageFinance={permissions.canManageFinance}
                  defaultBackupEmail={church.contactEmail || user?.email || ""}
                />
              ) : (
                <UpgradeGateCard
                  requiredTier="PRO"
                  featureTitle="Reports & Analytics Suite"
                  description="Unlock visual Attendance Trend Line Charts, Member Status Donut breakdowns, and Discipleship Journey Funnels for your pastoral leadership team."
                  onUpgradeClick={() => setScreen("billing")}
                />
              ))}

            {screen === "devotionals" &&
              (!activePlan.features.devotionals ? (
                <UpgradeGateCard
                  requiredTier="ADVANCE"
                  featureTitle="Bible Reading & Devotionals"
                  description="Publish daily scripture devotionals and church reading plans directly to your congregation."
                  onUpgradeClick={() => setScreen("billing")}
                />
              ) : (
                <MoreView
                  screen={screen}
                  church={church}
                  platformSettings={platformSettings}
                  hasLiveSermons={hasLiveSermons}
                  user={user}
                  membership={membership}
                  permissions={permissions}
                  announcements={announcements}
                  prayers={prayers}
                  devotionals={devotionals}
                  onNavigate={setScreen}
                  onUserMediaChange={handleUserMediaChange}
                  onAnnouncementsChange={setAnnouncements}
                  onPrayersChange={setPrayers}
                  onDevotionalsChange={setDevotionals}
                />
              ))}

            {screen === "billing" && (
              <BillingView
                church={church}
                canManageChurch={permissions.canManageChurch}
                usage={{
                  members: members.length,
                  lifeGroups: groups.length,
                  givingChannels: initialChannels.length,
                }}
                history={subscriptions}
                platformSettings={platformSettings}
                onNavigate={setScreen}
                onPlanUpdated={handlePlanUpdated}
              />
            )}

            {screen === "sermons" &&
              (hasLiveSermons ? (
                <SermonsView
                  churchSlug={church.slug}
                  sermons={sermons}
                  canManage={permissions.canPostAnnouncement}
                  onNavigate={setScreen}
                  onSermonsChange={setSermons}
                />
              ) : (
                <UpgradeGateCard
                  requiredTier="ADVANCE"
                  featureTitle="Live Services & Sermon Recordings"
                  description="Stream YouTube Live / Facebook Live services directly inside your church app and build a replay library for your congregation."
                  onUpgradeClick={() => setScreen("billing")}
                />
              ))}

            {screen === "bookings" && church.customModules.pastoralBooking && (
              <BookingsView
                churchSlug={church.slug}
                user={user}
                bookings={bookings}
                canManage={permissions.canAccessAdmin}
                onNavigate={setScreen}
                onBookingsChange={setBookings}
              />
            )}

            {screen === "roster" && (
              <RosterView
                church={church}
                rosters={rosters}
                members={members}
                canManage={permissions.canAccessAdmin}
                onNavigate={setScreen}
                onRostersChange={setRosters}
              />
            )}

            {screen === "certificates" && permissions.canAccessAdmin && (
              <CertificatesView
                church={church}
                members={members}
                onNavigate={setScreen}
              />
            )}

            {screen === "requests" && permissions.canAccessAdmin && (
              <FeatureRequestView
                church={church}
                requests={featureRequests}
                onNavigate={setScreen}
                onRequestsChange={setFeatureRequests}
              />
            )}

            {(screen === "more" ||
              screen === "announcements" ||
              screen === "prayers" ||
              screen === "qrid" ||
              screen === "security") && (
              <MoreView
                screen={screen}
                church={church}
                platformSettings={platformSettings}
                hasLiveSermons={hasLiveSermons}
                user={user}
                membership={membership}
                permissions={permissions}
                announcements={announcements}
                prayers={prayers}
                devotionals={devotionals}
                onNavigate={setScreen}
                onAnnouncementsChange={setAnnouncements}
                onPrayersChange={setPrayers}
                onDevotionalsChange={setDevotionals}
              />
            )}
          </main>
        </div>
      </div>

      {/* Global Real-Time Incoming Ringing Video/Voice Call Overlay */}
      {membership && membership.memberStatus !== "PENDING_APPROVAL" && (
        <IncomingCallOverlay
          churchSlug={church.slug}
          enabled={Boolean(user && membership)}
          outgoingCall={outgoingCall}
          onOutgoingCallChange={setOutgoingCall}
          onAcceptCall={(room) => {
            setQuickVideoRoom(room);
            setScreen("video");
          }}
        />
      )}

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0d1017]/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-2xl grid-cols-5 py-1.5">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === "more" ? isMoreSubScreen : screen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setScreen(item.id)}
                className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-bold transition ${
                  active ? "text-[#e5b454]" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

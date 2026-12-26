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
  ClipboardCheck,
  Crown,
  HandHeart,
  HeartHandshake,
  Home,
  Loader2,
  Menu,
  MessageSquarePlus,
  PlayCircle,
  QrCode,
  Settings,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import {
  getPlan,
  getSubscriptionLifecycle,
  normalizePlanTier,
} from "@/lib/plans";
import { formatDate } from "@/lib/format";
import { ChurchEmblem } from "./ChurchEmblem";
import { DashboardView } from "./church-app/DashboardView";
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
import {
  AnnouncementItem,
  AppScreen,
  AttendanceItem,
  ChurchInfo,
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
  PastoralBookingItem,
  Permissions,
  PlatformPaymentSettings,
  PrayerItem,
  ServiceRosterItem,
  SubscriptionRecordItem,
} from "./church-app/types";

interface ChurchPortalClientProps {
  church: ChurchInfo;
  user: { id: string; fullName: string; email: string } | null;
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
}

export function ChurchPortalClient({
  church: initialChurch,
  user,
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
}: ChurchPortalClientProps) {
  const router = useRouter();
  const [church, setChurch] = useState(initialChurch);
  const [screen, setScreen] = useState<AppScreen>("home");
  const [membership, setMembership] = useState(initialMembership);
  const [joining, setJoining] = useState(false);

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
        (a) => a.serviceDate === latestDate && a.status === "PRESENT"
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
    { id: "qrid", label: "QR ID & Invite", icon: QrCode },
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
    { id: "members", label: "Members", icon: Users },
    { id: "groups", label: "Life Groups", icon: UsersRound },
    { id: "events", label: "Events", icon: Calendar },
    { id: "more", label: "More", icon: Menu },
  ];

  const isMoreSubScreen =
    screen === "more" ||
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
    screen === "certificates";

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

            {permissions.canAccessAdmin && (
              <Link
                href={`/c/${church.slug}/admin`}
                className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-2.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/40"
              >
                <Settings className="h-4 w-4 text-[#e5b454]" />
                Church Settings &amp; Admin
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
                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-extrabold text-[#090b10]"
                    style={{
                      backgroundColor: church.primaryColor,
                      borderColor: "rgba(255,255,255,0.2)",
                    }}
                    title={user.fullName}
                  >
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </button>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5">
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
                userName={user?.fullName || "Guest"}
                isSignedIn={Boolean(user)}
                isMember={Boolean(membership)}
                refLeaderId={refLeaderId}
                canAccessAdmin={permissions.canAccessAdmin}
                canManageChurch={permissions.canManageChurch}
                canManageFinance={permissions.canManageFinance}
                hasLiveSermons={hasLiveSermons}
                members={members}
                groups={groups}
                attendance={attendance}
                events={events}
                sermons={sermons}
                latestAttendanceCount={latestAttendanceCount}
                onNavigate={setScreen}
              />
            )}

            {screen === "members" && (
              <MembersView
                churchSlug={church.slug}
                members={members}
                groups={groups}
                currentMembershipId={membership?.id ?? null}
                currentRole={membership?.role ?? null}
                canManage={permissions.canAccessAdmin}
                onMembersChange={setMembers}
              />
            )}

            {screen === "groups" && (
              <LifeGroupsView
                churchSlug={church.slug}
                groups={groups}
                currentMembershipId={membership?.id ?? null}
                canManage={permissions.canAccessAdmin}
                onGroupsChange={setGroups}
              />
            )}

            {screen === "attendance" &&
              (activePlan.features.attendance ? (
                <AttendanceView
                  churchSlug={church.slug}
                  members={members}
                  records={attendance}
                  canManage={permissions.canAccessAdmin}
                  onRecordsChange={setAttendance}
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
                channels={initialChannels}
                funds={initialFunds}
                donations={donations}
                expenses={expenses}
                onDonationsChange={setDonations}
                onExpensesChange={setExpenses}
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

"use client";

import Link from "next/link";
import {
  BarChart3,
  Calendar,
  ClipboardCheck,
  Compass,
  Heart,
  HeartHandshake,
  PlayCircle,
  Radio,
  Sparkles,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import {
  AppScreen,
  ChurchInfo,
  ChurchSermonItem,
  EventItem,
  LifeGroupItem,
  MemberItem,
} from "./types";

interface DashboardViewProps {
  church: ChurchInfo;
  userName: string;
  isSignedIn: boolean;
  isMember: boolean;
  refLeaderId?: string | null;
  canManageChurch: boolean;
  canManageFinance: boolean;
  hasLiveSermons: boolean;
  members: MemberItem[];
  groups: LifeGroupItem[];
  events: EventItem[];
  sermons: ChurchSermonItem[];
  latestAttendanceCount: number;
  onNavigate: (screen: AppScreen) => void;
}

export function DashboardView({
  church,
  userName,
  isSignedIn,
  isMember,
  refLeaderId,
  canManageChurch,
  canManageFinance,
  hasLiveSermons,
  members,
  groups,
  events,
  sermons,
  latestAttendanceCount,
  onNavigate,
}: DashboardViewProps) {
  const newBelieversCount = members.filter(
    (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
  ).length;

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

      {/* LIVE SERVICE PULSING BANNER */}
      {hasLiveSermons && liveSermon && (
        <button
          onClick={() => onNavigate("sermons")}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-rose-500/60 bg-gradient-to-r from-rose-600/30 via-rose-500/20 to-[#141821] p-4 text-left shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-md">
              <Radio className="h-5 w-5 animate-pulse" />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                <span className="h-2 w-2 rounded-full bg-rose-400 animate-ping" />
                LIVE SERVICE NOW • WATCH INSIDE APP
              </p>
              <p className="truncate text-sm font-extrabold text-white">
                {liveSermon.title}
              </p>
              <p className="truncate text-[11px] text-slate-300">
                Speaker: {liveSermon.speaker}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-rose-500 px-3 py-1.5 text-[11px] font-extrabold text-white">
            Watch →
          </span>
        </button>
      )}

      {/* Warm Gold Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#2b2113] via-[#1b1610] to-[#11151f] p-5">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full opacity-25 blur-2xl"
          style={{ backgroundColor: church.primaryColor }}
        />
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          {church.city || "Church Dashboard"}
          {church.serviceSchedule ? ` • ${church.serviceSchedule}` : ""}
        </p>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
          Welcome, {firstName}!
        </h2>
        {church.tagline && (
          <p className="mt-0.5 text-xs italic" style={{ color: church.primaryColor }}>
            {church.tagline}
          </p>
        )}
      </div>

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
          <p className="mt-3 text-3xl font-extrabold tracking-tight">{members.length}</p>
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

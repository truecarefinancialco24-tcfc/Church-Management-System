"use client";

import {
  BarChart3,
  Calendar,
  ClipboardCheck,
  Heart,
  HeartHandshake,
  TrendingUp,
  Users,
  UsersRound,
} from "lucide-react";
import { AppScreen, ChurchInfo, EventItem, LifeGroupItem, MemberItem } from "./types";

interface DashboardViewProps {
  church: ChurchInfo;
  userName: string;
  members: MemberItem[];
  groups: LifeGroupItem[];
  events: EventItem[];
  latestAttendanceCount: number;
  onNavigate: (screen: AppScreen) => void;
}

export function DashboardView({
  church,
  userName,
  members,
  groups,
  events,
  latestAttendanceCount,
  onNavigate,
}: DashboardViewProps) {
  const newBelieversCount = members.filter(
    (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
  ).length;

  const upcomingEvents = events
    .filter((e) => new Date(e.startAt).getTime() >= Date.now() - 86400000)
    .slice(0, 3);

  const firstName = userName.split(" ").slice(0, 2).join(" ");

  return (
    <div className="space-y-5">
      {/* Warm Gold Hero Welcome Banner (Mockup Screen 2) */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#2b2113] via-[#1b1610] to-[#11151f] p-5">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full opacity-25 blur-2xl"
          style={{ backgroundColor: church.primaryColor }}
        />
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          {church.city || "Church Dashboard"}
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

      {/* 4 Vibrant KPI Stat Cards (2x2 Grid — exact Mockup Screen 2 style) */}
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

      {/* Quick Action Pills for Attendance, Finances, Reports */}
      <div className="grid grid-cols-3 gap-2.5">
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
          <span className="text-[11px] font-bold text-slate-200">Finances</span>
        </button>
        <button
          onClick={() => onNavigate("reports")}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-3 text-center transition hover:border-[#e5b454]/40"
        >
          <BarChart3 className="h-5 w-5 text-sky-400" />
          <span className="text-[11px] font-bold text-slate-200">Reports</span>
        </button>
      </div>

      {/* Today's Schedule / Upcoming Events (Mockup Screen 2) */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Today&apos;s &amp; Upcoming Schedule</h3>
          <button
            onClick={() => onNavigate("events")}
            className="text-xs font-bold text-[#e5b454] hover:underline"
          >
            View All
          </button>
        </div>

        <div className="space-y-2.5">
          {upcomingEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#121620] p-6 text-center text-xs text-slate-400">
              No upcoming events scheduled yet.
            </div>
          ) : (
            upcomingEvents.map((ev) => {
              const d = new Date(ev.startAt);
              const day = d.getDate().toString().padStart(2, "0");
              const month = d
                .toLocaleDateString("en-US", { month: "short" })
                .toUpperCase();
              const timeStr = d.toLocaleTimeString("en-PH", {
                hour: "numeric",
                minute: "2-digit",
              });

              return (
                <button
                  key={ev.id}
                  onClick={() => onNavigate("events")}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-[#141821] p-3.5 text-left transition hover:border-[#e5b454]/40"
                >
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#f5efe6] text-[#090b10]">
                    <span className="text-base font-extrabold leading-none">{day}</span>
                    <span className="text-[10px] font-bold tracking-wider">{month}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">{ev.title}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{timeStr}</p>
                    {ev.location && (
                      <p className="truncate text-[11px] text-slate-500">{ev.location}</p>
                    )}
                  </div>
                  <Calendar className="h-4 w-4 shrink-0 text-[#e5b454]" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

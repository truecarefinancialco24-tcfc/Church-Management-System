"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { DISCIPLESHIP_STAGES } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { AttendanceItem, MemberItem } from "./types";

interface ReportsViewProps {
  churchSlug?: string;
  members: MemberItem[];
  records: AttendanceItem[];
}

export function ReportsView({
  churchSlug = "church",
  members,
  records,
}: ReportsViewProps) {
  const [tab, setTab] = useState<"attendance" | "members" | "discipleship">("attendance");

  // Compute Attendance Trend across last 5 recorded dates
  const dateTotalsMap = new Map<string, number>();
  for (const r of records) {
    if (r.status === "PRESENT") {
      dateTotalsMap.set(r.serviceDate, (dateTotalsMap.get(r.serviceDate) || 0) + 1);
    }
  }
  const sortedDates = Array.from(dateTotalsMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-5);

  const trendPoints =
    sortedDates.length > 0
      ? sortedDates.map(([date, count], idx) => ({
          label: `W${idx + 1}`,
          date,
          count,
        }))
      : [
          { label: "W1", date: "", count: 0 },
          { label: "W2", date: "", count: 0 },
        ];

  const maxAtt = Math.max(...trendPoints.map((p) => p.count), 5);

  // Member Status Donut Breakdown (Mockup Screen 9)
  const totalMems = Math.max(members.length, 1);
  const statusBuckets = [
    {
      label: "Active",
      count: members.filter((m) => m.memberStatus === "ACTIVE").length,
      color: "#10b981",
    },
    {
      label: "New Believers",
      count: members.filter(
        (m) => m.memberStatus === "NEW_BELIEVER" || m.memberStatus === "FIRST_TIMER"
      ).length,
      color: "#e5b454",
    },
    {
      label: "Leaders",
      count: members.filter(
        (m) => m.memberStatus === "LEADER" || m.role === "OWNER" || m.role === "LEADER"
      ).length,
      color: "#3b82f6",
    },
    {
      label: "In Discipleship",
      count: members.filter((m) => m.memberStatus === "IN_DISCIPLESHIP").length,
      color: "#a855f7",
    },
  ];

  // Build SVG Donut arcs
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const bucketTotal = Math.max(
    statusBuckets.reduce((a, b) => a + b.count, 0),
    1
  );
  const donutSegments = statusBuckets.reduce<
    Array<{
      label: string;
      count: number;
      color: string;
      dash: number;
      offset: number;
      pct: number;
    }>
  >((acc, b) => {
    const prevSum = acc.reduce((sum, item) => sum + item.dash, 0);
    const ratio = b.count / bucketTotal;
    const dash = ratio * circumference;
    acc.push({
      ...b,
      dash,
      offset: -prevSum,
      pct: Math.round(ratio * 100),
    });
    return acc;
  }, []);

  // SVG Line Chart geometry
  const svgW = 300;
  const svgH = 130;
  const padX = 24;
  const padY = 20;
  const stepX =
    trendPoints.length > 1
      ? (svgW - padX * 2) / (trendPoints.length - 1)
      : 0;
  const coords = trendPoints.map((pt, i) => ({
    x: padX + i * stepX,
    y: svgH - padY - (pt.count / maxAtt) * (svgH - padY * 2),
    ...pt,
  }));
  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");

  function handleExportMembersCsv() {
    downloadCsv(
      `${churchSlug}-members-discipleship-report`,
      [
        "Full Name",
        "Email",
        "Phone",
        "Role",
        "Status",
        "Age Group",
        "Life Group",
        "Ministry Team",
        "Discipleship Stage",
        "QR Token",
      ],
      members.map((m) => [
        m.fullName,
        m.email,
        m.phone || "",
        m.role,
        m.memberStatus,
        m.ageGroup,
        m.lifeGroups.map((g) => g.name).join("; "),
        m.ministryTeam || "",
        DISCIPLESHIP_STAGES.find((s) => s.stage === m.discipleshipStage)?.title ||
          `Stage ${m.discipleshipStage}`,
        m.qrToken,
      ])
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-white">Reports &amp; Analytics</h2>
        <div className="flex items-center gap-2 no-print">
          <button
            onClick={handleExportMembersCsv}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
          >
            <Download className="h-3.5 w-3.5 text-[#e5b454]" />
            Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
          >
            <Printer className="h-3.5 w-3.5 text-[#e5b454]" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Sub-tabs (Mockup Screen 9) */}
      <div className="grid grid-cols-3 gap-2">
        {(["attendance", "members", "discipleship"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-xl py-2 text-xs font-extrabold capitalize transition ${
              tab === t
                ? "bg-[#e5b454] text-[#090b10]"
                : "border border-white/10 bg-[#141821] text-slate-300"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Attendance Trend Line Chart */}
      {(tab === "attendance" || tab === "members") && (
        <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
          <p className="mb-3 text-sm font-bold text-white">Attendance Trend</p>
          <svg
            viewBox={`0 0 ${svgW} ${svgH + 18}`}
            className="h-44 w-full overflow-visible"
          >
            {/* Subtle horizontal grid */}
            {[0.25, 0.5, 0.75, 1].map((g) => {
              const y = svgH - padY - g * (svgH - padY * 2);
              return (
                <line
                  key={g}
                  x1={padX}
                  x2={svgW - padX}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
              );
            })}
            <polyline
              fill="none"
              stroke="#e5b454"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
            {coords.map((c, idx) => (
              <g key={idx}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r="5"
                  fill="#090b10"
                  stroke="#e5b454"
                  strokeWidth="2.5"
                />
                <text
                  x={c.x}
                  y={c.y - 10}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="10"
                  fontWeight="700"
                >
                  {c.count}
                </text>
                <text
                  x={c.x}
                  y={svgH + 6}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                  fontWeight="600"
                >
                  {c.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Member Status Donut Chart (Mockup Screen 9) */}
      {(tab === "attendance" || tab === "members") && (
        <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
          <p className="mb-4 text-sm font-bold text-white">Member Status</p>
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#1f2533"
                  strokeWidth="14"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.label}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={`${seg.dash} ${circumference}`}
                    strokeDashoffset={seg.offset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold text-white">
                  {members.length}
                </span>
                <span className="text-[10px] text-slate-400">Members</span>
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {donutSegments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="flex items-center gap-2 font-semibold text-slate-200">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-mono font-bold text-slate-300">
                    {seg.count} ({seg.pct}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Discipleship Journey Pipeline Breakdown */}
      {tab === "discipleship" && (
        <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-4">
          <p className="text-sm font-bold text-white">
            Discipleship Journey Breakdown
          </p>
          {DISCIPLESHIP_STAGES.map((st) => {
            const count = members.filter(
              (m) => m.discipleshipStage >= st.stage
            ).length;
            const pct = Math.round((count / totalMems) * 100);
            return (
              <div key={st.stage} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">
                    Stage {st.stage}: {st.title}
                  </span>
                  <span className="font-mono font-bold text-[#e5b454]">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b0e15]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#b88428] to-[#f0c76e]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

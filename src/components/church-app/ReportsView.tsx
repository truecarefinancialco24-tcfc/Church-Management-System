"use client";

import { useState } from "react";
import {
  CheckCircle2,
  CloudDownload,
  Download,
  FileSpreadsheet,
  Loader2,
  Mail,
  Printer,
  Send,
} from "lucide-react";
import { DISCIPLESHIP_STAGES, formatCurrency } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import {
  AttendanceItem,
  ChurchInfo,
  DonationItem,
  ExpenseItem,
  LifeGroupItem,
  MemberItem,
} from "./types";

interface ReportsViewProps {
  church?: ChurchInfo;
  churchSlug?: string;
  members: MemberItem[];
  groups?: LifeGroupItem[];
  records: AttendanceItem[];
  donations?: DonationItem[];
  expenses?: ExpenseItem[];
  canManageChurch?: boolean;
  canManageFinance?: boolean;
  defaultBackupEmail?: string;
}

export function ReportsView({
  church,
  churchSlug = "church",
  members,
  groups = [],
  records,
  donations = [],
  expenses = [],
  canManageChurch = false,
  canManageFinance = false,
  defaultBackupEmail = "",
}: ReportsViewProps) {
  const [tab, setTab] = useState<"attendance" | "members" | "discipleship">("attendance");
  const [backupEmail, setBackupEmail] = useState(defaultBackupEmail);
  const [sendingBackup, setSendingBackup] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const verifiedIncome = donations
    .filter((d) => d.status === "VERIFIED")
    .reduce((sum, d) => sum + d.amount, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const netBalance = verifiedIncome - totalExpenses;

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

  // Member Status Donut Breakdown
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

  function handleExportFinancesCsv() {
    downloadCsv(
      `${churchSlug}-finances-report`,
      ["Type", "Date", "Name / Title", "Category / Fund", "Channel", "Status", "Amount (PHP)", "Reference"],
      [
        ...donations.map((d) => [
          "GIVING",
          d.createdAt.slice(0, 10),
          d.donorName,
          d.fundName,
          d.channelLabel,
          d.status,
          String(d.amount),
          d.referenceNo || d.receiptNo || "",
        ]),
        ...expenses.map((ex) => [
          "EXPENSE",
          ex.expenseDate.slice(0, 10),
          ex.title,
          ex.category,
          "Church Treasury",
          "RECORDED",
          String(-ex.amount),
          ex.notes || "",
        ]),
      ]
    );
  }

  async function handleEmailBackup(e: React.FormEvent) {
    e.preventDefault();
    setSendingBackup(true);
    setBackupNotice(null);
    setBackupError(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/backup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: backupEmail.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBackupError(data.error || "Could not send backup email.");
      } else {
        setBackupNotice(
          data.message || "Church backup & report sent to your Gmail!"
        );
      }
    } catch {
      setBackupError("Network error sending backup email.");
    } finally {
      setSendingBackup(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* OFFICIAL PRINT-ONLY EXECUTIVE HEADER (Clean White Paper) */}
      <div className="print-only mb-5 border-b-2 border-slate-800 pb-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-600">
              Official Church Ministry Report
            </p>
            <h1 className="mt-0.5 text-2xl font-extrabold text-slate-900">
              {church?.name || churchSlug}
            </h1>
            {(church?.city || church?.address) && (
              <p className="text-xs text-slate-600">
                {[church.address, church.city].filter(Boolean).join(" • ")}
              </p>
            )}
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-bold text-slate-900">Generated Date</p>
            <p>{new Date().toLocaleDateString("en-PH", { dateStyle: "long" })}</p>
            <p className="mt-0.5 text-[10px] uppercase text-slate-500">
              ChurchOne Management System
            </p>
          </div>
        </div>

        {/* Print KPI Summary Row */}
        <div className="mt-4 grid grid-cols-4 gap-3 text-left">
          <div className="rounded-lg border border-slate-300 p-2.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Total Members</p>
            <p className="text-lg font-extrabold text-slate-900">{members.length}</p>
          </div>
          <div className="rounded-lg border border-slate-300 p-2.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Life Groups</p>
            <p className="text-lg font-extrabold text-slate-900">{groups.length}</p>
          </div>
          <div className="rounded-lg border border-slate-300 p-2.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Verified Giving</p>
            <p className="text-lg font-extrabold text-slate-900">
              {canManageFinance ? formatCurrency(verifiedIncome) : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-300 p-2.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Net Balance</p>
            <p className="text-lg font-extrabold text-slate-900">
              {canManageFinance ? formatCurrency(netBalance) : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-white">Reports &amp; Analytics</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-3.5 py-2 text-xs font-extrabold text-[#090b10] shadow-md hover:brightness-110"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Save, Export & Email Backup Toolkit (Google Sheets / Google Drive / Gmail) */}
      <div className="no-print space-y-3 rounded-3xl border border-[#e5b454]/25 bg-[#141821] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-white">
              Backup &amp; Save to Google Drive, Google Sheets, or Gmail
            </p>
            <p className="text-[11px] text-slate-400">
              Download spreadsheets/backups for Google Drive, print an official PDF report, or email a full copy to Gmail.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportMembersCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]/50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            Members CSV (Google Sheets)
          </button>

          {canManageFinance && (
            <button
              type="button"
              onClick={handleExportFinancesCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]/50"
            >
              <Download className="h-3.5 w-3.5 text-[#e5b454]" />
              Finances CSV (Google Sheets)
            </button>
          )}

          {canManageChurch && (
            <a
              href={`/api/churches/${churchSlug}/backup`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              Download Full Backup (.json)
            </a>
          )}
        </div>

        {canManageChurch && (
          <form
            onSubmit={handleEmailBackup}
            className="flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                required
                value={backupEmail}
                onChange={(e) => setBackupEmail(e.target.value)}
                placeholder="Enter Gmail address to receive church report & backup..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>
            <button
              type="submit"
              disabled={sendingBackup}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#e5b454] px-4 py-2 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
            >
              {sendingBackup ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Email Backup to Gmail
            </button>
          </form>
        )}

        {backupNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{backupNotice}</span>
          </div>
        )}
        {backupError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
            {backupError}
          </div>
        )}
      </div>

      {/* Sub-tabs (hidden on print so ALL sections print cleanly!) */}
      <div className="no-print grid grid-cols-3 gap-2">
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
      <div
        className={`print-light print-break-inside-avoid rounded-3xl border border-white/10 bg-[#141821] p-5 ${
          tab === "attendance" || tab === "members" ? "block" : "hidden print:block"
        }`}
      >
        <p className="mb-3 text-sm font-bold text-white">Attendance Trend</p>
        <svg
          viewBox={`0 0 ${svgW} ${svgH + 18}`}
          className="h-44 w-full overflow-visible"
        >
          {[0.25, 0.5, 0.75, 1].map((g) => {
            const y = svgH - padY - g * (svgH - padY * 2);
            return (
              <line
                key={g}
                x1={padX}
                x2={svgW - padX}
                y1={y}
                y2={y}
                stroke="rgba(148,163,184,0.22)"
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
                fill="#e5b454"
                fontSize="10"
                fontWeight="700"
              >
                {c.count}
              </text>
              <text
                x={c.x}
                y={svgH + 6}
                textAnchor="middle"
                fill="#64748b"
                fontSize="10"
                fontWeight="600"
              >
                {c.date || c.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Member Status Donut Chart */}
      <div
        className={`print-light print-break-inside-avoid rounded-3xl border border-white/10 bg-[#141821] p-5 ${
          tab === "attendance" || tab === "members" ? "block" : "hidden print:block"
        }`}
      >
        <p className="mb-4 text-sm font-bold text-white">Member Status Breakdown</p>
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <div className="relative h-32 w-32 shrink-0">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#e2e8f0"
                strokeOpacity="0.2"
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

      {/* Discipleship Journey Pipeline Breakdown */}
      <div
        className={`print-light print-break-inside-avoid rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-4 ${
          tab === "discipleship" ? "block" : "hidden print:block"
        }`}
      >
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
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#b88428] to-[#f0c76e]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* PRINT-ONLY FINANCIAL & MEMBER DIRECTORY SUMMARY TABLES */}
      {canManageFinance && (
        <div className="print-only print-break-inside-avoid mt-5 rounded-xl border border-slate-300 p-4">
          <h3 className="text-sm font-extrabold text-slate-900">
            Financial Summary (Tithes, Offerings &amp; Expenses)
          </h3>
          <div className="mt-2 grid grid-cols-3 gap-3 text-xs">
            <p>
              Verified Income:{" "}
              <strong>{formatCurrency(verifiedIncome)}</strong>
            </p>
            <p>
              Total Expenses:{" "}
              <strong>{formatCurrency(totalExpenses)}</strong>
            </p>
            <p>
              Net Balance:{" "}
              <strong>{formatCurrency(netBalance)}</strong>
            </p>
          </div>
        </div>
      )}

      <div className="print-only mt-5 rounded-xl border border-slate-300 p-4">
        <h3 className="mb-2 text-sm font-extrabold text-slate-900">
          Member Roster ({members.length})
        </h3>
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-b border-slate-400 text-slate-700">
              <th className="py-1.5 pr-2">Name</th>
              <th className="py-1.5 pr-2">Email / Phone</th>
              <th className="py-1.5 pr-2">Role</th>
              <th className="py-1.5 pr-2">Status</th>
              <th className="py-1.5">Discipleship</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="border-b border-slate-200 text-slate-800">
                <td className="py-1.5 pr-2 font-semibold">{m.fullName}</td>
                <td className="py-1.5 pr-2">
                  {m.email}
                  {m.phone ? ` • ${m.phone}` : ""}
                </td>
                <td className="py-1.5 pr-2">{m.role}</td>
                <td className="py-1.5 pr-2">{m.memberStatus}</td>
                <td className="py-1.5">Stage {m.discipleshipStage}/5</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

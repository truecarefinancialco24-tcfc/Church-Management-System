"use client";

import { useState } from "react";
import {
  Baby,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { ROLE_LABELS } from "@/lib/format";
import { QrScannerModal } from "./QrScannerModal";
import { AttendanceItem, MemberItem } from "./types";

interface AttendanceViewProps {
  churchSlug: string;
  members: MemberItem[];
  records: AttendanceItem[];
  canManage: boolean;
  canAssignMonitors?: boolean;
  onRecordsChange: (next: AttendanceItem[]) => void;
  onMembersChange?: (next: MemberItem[]) => void;
}

const SERVICE_TYPES = [
  { key: "SUNDAY", label: "Sunday" },
  { key: "MIDWEEK", label: "Midweek" },
  { key: "LIFE_GROUP", label: "Life Group" },
  { key: "WOMEN", label: "Women's" },
  { key: "MEN", label: "Men's" },
  { key: "YOUTH", label: "Youth" },
  { key: "KIDS", label: "Kids" },
  { key: "PRAYER", label: "Prayer" },
] as const;

type ServiceTypeKey = (typeof SERVICE_TYPES)[number]["key"];

function shiftDate(iso: string, deltaDays: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function formatReadableDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AttendanceView({
  churchSlug,
  members,
  records,
  canManage,
  canAssignMonitors = false,
  onRecordsChange,
  onMembersChange,
}: AttendanceViewProps) {
  const latestDate =
    records.length > 0
      ? [...records].sort((a, b) => b.serviceDate.localeCompare(a.serviceDate))[0]
          .serviceDate
      : new Date().toISOString().slice(0, 10);

  const [selectedDate, setSelectedDate] = useState(latestDate);
  const [serviceType, setServiceType] = useState<ServiceTypeKey>("SUNDAY");
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showMonitorsModal, setShowMonitorsModal] = useState(false);
  const [monitorSearch, setMonitorSearch] = useState("");
  const [togglingMonitorId, setTogglingMonitorId] = useState<string | null>(
    null
  );

  async function handleToggleMonitor(member: MemberItem) {
    if (!canAssignMonitors) return;
    setTogglingMonitorId(member.id);
    const nextVal = !member.canTrackAttendance;
    try {
      const res = await fetch(`/api/churches/${churchSlug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: member.id,
          canTrackAttendance: nextVal,
        }),
      });
      if (res.ok) {
        onMembersChange?.(
          members.map((m) =>
            m.id === member.id ? { ...m, canTrackAttendance: nextVal } : m
          )
        );
      }
    } finally {
      setTogglingMonitorId(null);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `${churchSlug}-attendance-${selectedDate}-${serviceType.toLowerCase()}`,
      ["Member Name", "Age Group", "Life Group", "QR Token", "Date", "Service", "Status"],
      members.map((m) => [
        m.fullName,
        m.ageGroup,
        m.lifeGroups[0]?.name || "",
        m.qrToken,
        selectedDate,
        serviceType,
        statusMap.get(m.id) === "PRESENT"
          ? "PRESENT"
          : statusMap.get(m.id) === "LATE"
            ? "LATE"
            : "ABSENT",
      ])
    );
  }

  // Map membershipId -> status for current date & serviceType
  const statusMap = new Map<string, string>();
  for (const r of records) {
    if (r.serviceDate === selectedDate && r.serviceType === serviceType) {
      statusMap.set(r.membershipId, r.status);
    }
  }

  const approvedMembers = members.filter(
    (m) => m.memberStatus !== "PENDING_APPROVAL"
  );
  const presentMembers = approvedMembers.filter(
    (m) => statusMap.get(m.id) === "PRESENT"
  );
  const lateMembers = approvedMembers.filter(
    (m) => statusMap.get(m.id) === "LATE"
  );
  const attendedMembers = [...presentMembers, ...lateMembers];
  const totalPresent = presentMembers.length;
  const totalLate = lateMembers.length;
  const totalAbsent = Math.max(0, approvedMembers.length - attendedMembers.length);
  const adultsPresent = attendedMembers.filter(
    (m) => m.ageGroup === "ADULT" || m.ageGroup === "YOUNG_PRO"
  ).length;
  const youthPresent = attendedMembers.filter((m) => m.ageGroup === "YOUTH").length;
  const kidsPresent = attendedMembers.filter((m) => m.ageGroup === "KIDS").length;

  const filteredMembers = approvedMembers.filter((m) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return m.fullName.toLowerCase().includes(q);
  });

  async function setMemberStatus(
    member: MemberItem,
    nextStatus: "PRESENT" | "LATE" | "ABSENT"
  ) {
    if (!canManage) return;
    setSavingId(member.id);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: member.id,
          serviceDate: selectedDate,
          serviceType,
          status: nextStatus,
        }),
      });
      if (res.ok) {
        const filtered = records.filter(
          (r) =>
            !(
              r.membershipId === member.id &&
              r.serviceDate === selectedDate &&
              r.serviceType === serviceType
            )
        );
        onRecordsChange([
          ...filtered,
          {
            membershipId: member.id,
            serviceDate: selectedDate,
            serviceType,
            status: nextStatus,
          },
        ]);
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-white">Attendance</h2>
          {!canManage && (
            <p className="text-[11px] text-slate-400">
              View-Only • Ask your Pastor to assign you as an Attendance Monitor to check in members.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          {canAssignMonitors && (
            <button
              onClick={() => {
                setMonitorSearch("");
                setShowMonitorsModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25"
              title="Assign church members/leaders who can monitor attendance"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Assign Monitors
            </button>
          )}
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
          >
            <Download className="h-3.5 w-3.5 text-[#e5b454]" />
            CSV
          </button>
          {canManage && (
            <button
              onClick={() => setShowScanner(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-3.5 py-1.5 text-xs font-extrabold text-[#090b10] shadow-md hover:brightness-110"
            >
              <QrCode className="h-3.5 w-3.5" />
              Scan QR
            </button>
          )}
        </div>
      </div>

      {/* PASTOR ASSIGN ATTENDANCE MONITORS MODAL */}
      {showMonitorsModal && canAssignMonitors && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-3xl border border-white/10 bg-[#121620] p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-base font-extrabold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Assign Attendance Monitors
                </h3>
                <p className="text-[11px] text-slate-400">
                  Choose which leaders, ushers, or workers can check in members &amp; scan attendance QR codes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMonitorsModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={monitorSearch}
                onChange={(e) => setMonitorSearch(e.target.value)}
                placeholder="Search church members..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {members
                .filter((m) => {
                  if (m.memberStatus === "PENDING_APPROVAL") return false;
                  const q = monitorSearch.toLowerCase().trim();
                  if (!q) return true;
                  return (
                    m.fullName.toLowerCase().includes(q) ||
                    (m.ministryTitle || "").toLowerCase().includes(q)
                  );
                })
                .map((m) => {
                  const isAlwaysAllowed =
                    m.role === "OWNER" || m.role === "ADMIN";
                  const enabled = isAlwaysAllowed || m.canTrackAttendance;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${
                        enabled
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-white/10 bg-[#0b0e15]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {m.fullName}
                        </p>
                        <p className="truncate text-[10px] text-slate-400">
                          {m.ministryTitle || ROLE_LABELS[m.role] || m.role}
                        </p>
                      </div>
                      {isAlwaysAllowed ? (
                        <span className="shrink-0 rounded-full bg-[#e5b454]/20 px-2.5 py-1 text-[10px] font-extrabold text-[#e5b454]">
                          Always Allowed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingMonitorId === m.id}
                          onClick={() => handleToggleMonitor(m)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                            m.canTrackAttendance
                              ? "bg-emerald-500 text-[#090b10]"
                              : "border border-white/15 bg-[#141821] text-slate-300 hover:border-[#e5b454]"
                          }`}
                        >
                          {togglingMonitorId === m.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : m.canTrackAttendance ? (
                            <>
                              <Check className="h-3 w-3" />
                              Monitor ON
                            </>
                          ) : (
                            "Assign"
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>

            <button
              type="button"
              onClick={() => setShowMonitorsModal(false)}
              className="mt-3 w-full rounded-xl bg-[#e5b454] py-2.5 text-xs font-extrabold text-[#090b10]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Date Stepper (Mockup Screen 6) */}
      <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#141821] px-3 py-2.5">
        <button
          onClick={() => setSelectedDate(shiftDate(selectedDate, -7))}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          title="Previous week"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-center">
          <p className="text-sm font-bold text-white">
            {formatReadableDate(selectedDate)}
          </p>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="mt-0.5 bg-transparent text-center text-[10px] text-[#e5b454] outline-none"
          />
        </div>
        <button
          onClick={() => setSelectedDate(shiftDate(selectedDate, 7))}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          title="Next week"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Service Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {SERVICE_TYPES.map((st) => (
          <button
            key={st.key}
            onClick={() => setServiceType(st.key)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              serviceType === st.key
                ? "bg-[#e5b454] text-[#090b10]"
                : "border border-white/10 bg-[#141821] text-slate-300"
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Attendance Status KPIs: Present, Late, Absent + Age Breakdown */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-gradient-to-br from-[#128a53] to-[#0b6139] p-3 text-white">
          <div className="flex items-center justify-between text-[11px] text-emerald-100">
            <span>Present</span>
            <Users className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-2xl font-extrabold">{totalPresent}</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#b47d2a] to-[#845919] p-3 text-white">
          <div className="flex items-center justify-between text-[11px] text-amber-100">
            <span>Late</span>
            <Clock className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-2xl font-extrabold">{totalLate}</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#b43043] to-[#7d1e2c] p-3 text-white">
          <div className="flex items-center justify-between text-[11px] text-rose-100">
            <span>Absent</span>
            <X className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-2xl font-extrabold">{totalAbsent}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-xl border border-white/10 bg-[#141821] px-2.5 py-2">
          <span className="flex items-center justify-center gap-1 text-blue-300">
            <User className="h-3 w-3" /> Adults: <strong>{adultsPresent}</strong>
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141821] px-2.5 py-2">
          <span className="flex items-center justify-center gap-1 text-purple-300">
            <Sparkles className="h-3 w-3" /> Youth: <strong>{youthPresent}</strong>
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141821] px-2.5 py-2">
          <span className="flex items-center justify-center gap-1 text-orange-300">
            <Baby className="h-3 w-3" /> Kids: <strong>{kidsPresent}</strong>
          </span>
        </div>
      </div>

      {/* Search & Live Check-In Rows */}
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

      <div className="space-y-2">
        {filteredMembers.map((m) => {
          const st = statusMap.get(m.id) || "ABSENT";
          const busy = savingId === m.id;
          return (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141821] px-3.5 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{m.fullName}</p>
                <p className="truncate text-[11px] text-slate-400">
                  {m.ageGroup} {m.lifeGroups[0] ? `• ${m.lifeGroups[0].name}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {(
                  [
                    {
                      id: "PRESENT" as const,
                      label: "Present",
                      active: "bg-emerald-500 text-[#090b10]",
                    },
                    {
                      id: "LATE" as const,
                      label: "Late",
                      active: "bg-amber-400 text-[#090b10]",
                    },
                    {
                      id: "ABSENT" as const,
                      label: "Absent",
                      active: "bg-rose-500 text-white",
                    },
                  ] as const
                ).map((btn) => {
                  const selected = st === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => setMemberStatus(m, btn.id)}
                      className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                        selected
                          ? btn.active
                          : "border border-white/10 bg-[#0b0e15] text-slate-400 hover:text-white"
                      } disabled:opacity-60`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {showScanner && (
        <QrScannerModal
          churchSlug={churchSlug}
          serviceDate={selectedDate}
          serviceType={serviceType}
          onCheckedIn={(record) => {
            const next = records.filter(
              (r) =>
                !(
                  r.membershipId === record.membershipId &&
                  r.serviceDate === record.serviceDate &&
                  r.serviceType === record.serviceType
                )
            );
            onRecordsChange([...next, record]);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
}

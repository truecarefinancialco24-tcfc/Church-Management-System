"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileClock,
  HeartHandshake,
  LayoutDashboard,
  Loader2,
  Palette,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  PROVIDER_LABELS,
  ROLE_LABELS,
} from "@/lib/format";
import { ChurchEmblem } from "./ChurchEmblem";
import { compressImageFile } from "@/lib/image-compress";

type AdminTab = "overview" | "treasury" | "members" | "settings" | "audit";

interface ChurchAdminProps {
  church: {
    id: string;
    name: string;
    slug: string;
    tagline: string | null;
    description: string | null;
    vision?: string | null;
    mission?: string | null;
    churchGoal?: string | null;
    coreValues?: string | null;
    logoUrl: string | null;
    bannerUrl?: string | null;
    primaryColor: string;
    accentColor: string;
    address: string | null;
    city: string | null;
    serviceSchedule: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    isVerified: boolean;
  };
  currentUser: {
    id: string;
    fullName: string;
    role: string;
  };
  permissions: {
    canManageChurch: boolean;
    canManageFinance: boolean;
    canManageRoles: boolean;
  };
  stats: {
    memberCount: number;
    announcementCount: number;
    prayerCount: number;
  };
  initialMembers: Array<{
    id: string;
    userId: string;
    fullName: string;
    email: string;
    phone: string | null;
    role: string;
    memberStatus: string;
    familyName: string | null;
    qrToken: string;
    joinedAt: string;
  }>;
  initialChannels: Array<{
    id: string;
    provider: string;
    label: string;
    accountName: string;
    accountNumber: string;
    instructions: string | null;
    qrImageUrl: string | null;
  }>;
  initialFunds: Array<{
    id: string;
    name: string;
    description: string | null;
    goalAmount: number | null;
  }>;
  initialDonations: Array<{
    id: string;
    donorName: string;
    amount: number;
    currency: string;
    referenceNo: string | null;
    proofUrl: string | null;
    notes: string | null;
    status: string;
    receiptNo: string | null;
    verifiedByName: string | null;
    createdAt: string;
    fundName: string;
    channelLabel: string;
  }>;
  initialEvents: Array<{
    id: string;
    title: string;
    description: string | null;
    location: string | null;
    startAt: string;
  }>;
  initialAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    details: string | null;
    actorName: string;
    createdAt: string;
  }>;
}

export function ChurchAdminClient({
  church,
  currentUser,
  permissions,
  stats,
  initialMembers,
  initialChannels,
  initialFunds,
  initialDonations,
  initialEvents,
  initialAuditLogs,
}: ChurchAdminProps) {
  const router = useRouter();
  const isStaff =
    currentUser.role === "OWNER" ||
    currentUser.role === "ADMIN" ||
    currentUser.role === "TREASURER" ||
    currentUser.role === "LEADER";
  const defaultTab: AdminTab = !isStaff
    ? "settings"
    : currentUser.role === "TREASURER"
      ? "treasury"
      : "overview";
  const [activeTab, setActiveTab] = useState<AdminTab>(defaultTab);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Events state
  const [events, setEvents] = useState(initialEvents);
  const [evTitle, setEvTitle] = useState("");
  const [evLocation, setEvLocation] = useState("");
  const [evStartAt, setEvStartAt] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);

  // Treasury state
  const [channels, setChannels] = useState(initialChannels);
  const [funds, setFunds] = useState(initialFunds);
  const [donations, setDonations] = useState(initialDonations);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const [chProvider, setChProvider] = useState<"GCASH" | "MAYA" | "QRPH" | "BANK">("GCASH");
  const [chLabel, setChLabel] = useState("");
  const [chAccountName, setChAccountName] = useState("");
  const [chAccountNumber, setChAccountNumber] = useState("");
  const [chInstructions, setChInstructions] = useState("");
  const [chQrImage, setChQrImage] = useState<string | null>(null);
  const [addingChannel, setAddingChannel] = useState(false);

  const [fundName, setFundName] = useState("");
  const [fundDesc, setFundDesc] = useState("");
  const [fundGoal, setFundGoal] = useState("");
  const [addingFund, setAddingFund] = useState(false);

  const [members, setMembers] = useState(initialMembers);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  const [churchName, setChurchName] = useState(church.name);
  const [logoUrl, setLogoUrl] = useState<string | null>(church.logoUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(
    church.bannerUrl || null
  );
  const [tagline, setTagline] = useState(church.tagline || "");
  const [description, setDescription] = useState(church.description || "");
  const [vision, setVision] = useState(church.vision || "");
  const [mission, setMission] = useState(church.mission || "");
  const [churchGoal, setChurchGoal] = useState(church.churchGoal || "");
  const [coreValues, setCoreValues] = useState(church.coreValues || "");
  const [primaryColor, setPrimaryColor] = useState(church.primaryColor);
  const [accentColor, setAccentColor] = useState(church.accentColor);
  const [city, setCity] = useState(church.city || "");
  const [address, setAddress] = useState(church.address || "");
  const [serviceSchedule, setServiceSchedule] = useState(church.serviceSchedule || "");
  const [contactEmail, setContactEmail] = useState(church.contactEmail || "");
  const [contactPhone, setContactPhone] = useState(church.contactPhone || "");
  const [savingSettings, setSavingSettings] = useState(false);

  function showSuccess(msg: string) {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  }

  async function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    setSavingEvent(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: evTitle,
          location: evLocation || undefined,
          startAt: evStartAt,
          description: evDesc || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Could not add event.");
      else {
        setEvents((prev) => [...prev, data.event]);
        setEvTitle("");
        setEvLocation("");
        setEvStartAt("");
        setEvDesc("");
        showSuccess("Event added to church calendar!");
      }
    } finally {
      setSavingEvent(false);
    }
  }

  function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250 * 1024) {
      setErrorMsg("QR image should be under 250 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setChQrImage(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAddChannel(e: React.FormEvent) {
    e.preventDefault();
    setAddingChannel(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: chProvider,
          label: chLabel,
          accountName: chAccountName,
          accountNumber: chAccountNumber,
          instructions: chInstructions || undefined,
          qrImageUrl: chQrImage,
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Failed to add giving account.");
      else {
        setChannels((prev) => [...prev, data.channel]);
        setChLabel("");
        setChAccountName("");
        setChAccountNumber("");
        setChInstructions("");
        setChQrImage(null);
        showSuccess("Direct giving account added & recorded in audit log.");
      }
    } finally {
      setAddingChannel(false);
    }
  }

  async function handleRemoveChannel(id: string) {
    const res = await fetch(
      `/api/churches/${church.slug}/giving/channels?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setChannels((prev) => prev.filter((c) => c.id !== id));
      showSuccess("Giving channel deactivated.");
    }
  }

  async function handleAddFund(e: React.FormEvent) {
    e.preventDefault();
    setAddingFund(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/funds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fundName,
          description: fundDesc || undefined,
          goalAmount: fundGoal ? parseFloat(fundGoal) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Failed to add fund.");
      else {
        setFunds((prev) => [...prev, data.fund]);
        setFundName("");
        setFundDesc("");
        setFundGoal("");
        showSuccess("Giving fund added!");
      }
    } finally {
      setAddingFund(false);
    }
  }

  async function handleVerifyDonation(id: string, status: "VERIFIED" | "REJECTED") {
    setVerifyingId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/churches/${church.slug}/giving/donations/${id}/verify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Failed to update donation.");
      else {
        setDonations((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: data.donation.status,
                  receiptNo: data.donation.receiptNo,
                  verifiedByName: data.donation.verifiedBy?.fullName ?? currentUser.fullName,
                }
              : d
          )
        );
        showSuccess(
          status === "VERIFIED"
            ? `Donation verified! Digital receipt ${data.donation.receiptNo} issued.`
            : "Donation marked as Rejected."
        );
      }
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleRoleChange(membershipId: string, newRole: string) {
    setUpdatingMemberId(membershipId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId, role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Could not update role.");
      else {
        setMembers((prev) =>
          prev.map((m) => (m.id === membershipId ? { ...m, role: data.member.role } : m))
        );
        showSuccess(`Updated member role to ${newRole}.`);
      }
    } finally {
      setUpdatingMemberId(null);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 320,
        maxHeight: 320,
        quality: 0.84,
      });
      setLogoUrl(compressed);
    } catch {
      setErrorMsg("Could not process logo image.");
    }
  }

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1100,
        maxHeight: 460,
        quality: 0.78,
      });
      setBannerUrl(compressed);
    } catch {
      setErrorMsg("Could not process cover photo.");
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: churchName,
          logoUrl,
          bannerUrl,
          tagline: tagline || null,
          description: description || null,
          vision: vision || null,
          mission: mission || null,
          churchGoal: churchGoal || null,
          coreValues: coreValues || null,
          primaryColor,
          accentColor,
          city: city || null,
          address: address || null,
          serviceSchedule: serviceSchedule || null,
          contactEmail: contactEmail || "",
          contactPhone: contactPhone || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Failed to save settings.");
      else {
        showSuccess("Church branding & profile updated!");
        router.refresh();
      }
    } finally {
      setSavingSettings(false);
    }
  }

  const verifiedTotal = donations
    .filter((d) => d.status === "VERIFIED")
    .reduce((acc, d) => acc + d.amount, 0);
  const pendingCount = donations.filter((d) => d.status === "PENDING").length;

  return (
    <div className="min-h-screen bg-[#090b10] pb-12 text-slate-100">
      <header className="border-b border-white/10 bg-[#0d1017]">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href={`/c/${church.slug}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#e5b454]" />
                Back to Church App
              </Link>
              <ChurchEmblem color={primaryColor} logoUrl={logoUrl} size={34} />
              <div>
                <h1 className="text-base font-extrabold text-white sm:text-lg">
                  {churchName} — Settings &amp; Admin
                </h1>
                <p className="text-xs text-slate-400">
                  Signed in as <strong className="text-[#e5b454]">{currentUser.fullName}</strong> (
                  {ROLE_LABELS[currentUser.role] || currentUser.role})
                </p>
              </div>
            </div>
            <span className="rounded-xl border border-[#e5b454]/30 bg-[#e5b454]/10 px-3 py-1.5 font-mono text-xs font-bold text-[#e5b454]">
              /c/{church.slug}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {isStaff && (
              <button
                onClick={() => setActiveTab("overview")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === "overview"
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "bg-[#141821] text-slate-300 hover:bg-white/10"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Overview &amp; Events
              </button>
            )}

            {permissions.canManageFinance && (
              <button
                onClick={() => setActiveTab("treasury")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === "treasury"
                    ? "bg-emerald-500 text-[#090b10]"
                    : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                }`}
              >
                <HeartHandshake className="h-3.5 w-3.5" />
                Direct Accounts &amp; Treasury
                {pendingCount > 0 && (
                  <span className="rounded-full bg-[#e5b454] px-1.5 py-0.5 text-[10px] font-extrabold text-[#090b10]">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}

            {isStaff && (
              <button
                onClick={() => setActiveTab("members")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === "members"
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "bg-[#141821] text-slate-300 hover:bg-white/10"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Roles &amp; Members ({members.length})
              </button>
            )}

            <button
              onClick={() => setActiveTab("settings")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === "settings"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              {permissions.canManageChurch
                ? "Church Settings & Branding"
                : "Church Info & Branding (View Only)"}
            </button>

            {(permissions.canManageChurch || permissions.canManageFinance) && (
              <button
                onClick={() => setActiveTab("audit")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === "audit"
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "bg-[#141821] text-slate-300 hover:bg-white/10"
                }`}
              >
                <FileClock className="h-3.5 w-3.5" />
                Security Audit Log
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {notice && (
          <div className="mb-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-2xl border border-red-500/30 bg-red-500/15 px-4 py-3 text-xs font-semibold text-red-300">
            {errorMsg}
          </div>
        )}

        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
                <p className="text-xs font-semibold text-slate-400">Total Members</p>
                <p className="mt-1 text-2xl font-extrabold text-[#e5b454]">
                  {stats.memberCount}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
                <p className="text-xs font-semibold text-slate-400">Announcements</p>
                <p className="mt-1 text-2xl font-extrabold text-white">
                  {stats.announcementCount}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
                <p className="text-xs font-semibold text-slate-400">Prayer Requests</p>
                <p className="mt-1 text-2xl font-extrabold text-white">
                  {stats.prayerCount}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
                <p className="text-xs font-semibold text-emerald-300">
                  Verified Direct Giving
                </p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-400">
                  {permissions.canManageFinance
                    ? formatCurrency(verifiedTotal)
                    : "Treasurer Only"}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleAddEvent}
                className="rounded-2xl border border-white/10 bg-[#141821] p-5 space-y-3"
              >
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Calendar className="h-4 w-4 text-[#e5b454]" />
                  Add Upcoming Church Event
                </h2>
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event title (e.g., Vision: Activated)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="datetime-local"
                    required
                    value={evStartAt}
                    onChange={(e) => setEvStartAt(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-sm text-white outline-none"
                  />
                  <input
                    type="text"
                    value={evLocation}
                    onChange={(e) => setEvLocation(e.target.value)}
                    placeholder="Location"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-sm text-white outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  placeholder="Short description..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-sm text-white outline-none"
                />
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-4 py-2.5 text-xs font-extrabold text-[#090b10]"
                >
                  {savingEvent ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Publish Event
                </button>
              </form>

              <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
                <h2 className="mb-3 text-sm font-bold text-white">
                  Scheduled Events ({events.length})
                </h2>
                <div className="space-y-2.5">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-white/5 bg-[#0b0e15] p-3"
                    >
                      <p className="text-xs font-bold text-white">{ev.title}</p>
                      <p className="text-[11px] font-medium text-[#e5b454]">
                        {formatDateTime(ev.startAt)}
                      </p>
                      {ev.location && (
                        <p className="text-[11px] text-slate-400">{ev.location}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "treasury" && permissions.canManageFinance && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Direct Giving Verification Queue &amp; Ledger
              </h2>
              <div className="space-y-3">
                {donations.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0b0e15] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          {formatCurrency(d.amount, d.currency)}
                        </span>
                        <span className="rounded-md bg-[#e5b454]/15 px-2 py-0.5 text-[11px] font-bold text-[#e5b454]">
                          {d.fundName}
                        </span>
                        {d.status === "VERIFIED" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Verified • {d.receiptNo}
                          </span>
                        ) : d.status === "REJECTED" ? (
                          <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-400">
                            Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                            <Clock className="h-3 w-3" /> Pending
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">
                        From <strong>{d.donorName}</strong> via {d.channelLabel} •{" "}
                        {formatDateTime(d.createdAt)}
                      </p>
                      {d.referenceNo && (
                        <p className="font-mono text-xs text-slate-400">
                          Ref No: {d.referenceNo}
                        </p>
                      )}
                    </div>

                    {d.status === "PENDING" && (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          disabled={verifyingId === d.id}
                          onClick={() => handleVerifyDonation(d.id, "VERIFIED")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-[#090b10]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verify &amp; Receipt
                        </button>
                        <button
                          disabled={verifyingId === d.id}
                          onClick={() => handleVerifyDonation(d.id, "REJECTED")}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-400"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#141821] p-5 space-y-4">
                <h3 className="text-sm font-bold text-white">
                  Church Direct Receiving Accounts
                </h3>
                <div className="space-y-2">
                  {channels.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b0e15] p-3"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">
                          {PROVIDER_LABELS[c.provider] || c.provider} — {c.label}
                        </p>
                        <p className="text-xs text-slate-400">
                          {c.accountName} •{" "}
                          <span className="font-mono font-bold text-[#e5b454]">
                            {c.accountNumber}
                          </span>
                        </p>
                      </div>
                      <button
                        onClick={() => handleRemoveChannel(c.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddChannel}
                  className="space-y-3 border-t border-white/10 pt-4"
                >
                  <p className="text-xs font-bold text-[#e5b454]">
                    + Add Direct Church Account
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <select
                      value={chProvider}
                      onChange={(e) =>
                        setChProvider(
                          e.target.value as "GCASH" | "MAYA" | "QRPH" | "BANK"
                        )
                      }
                      className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                    >
                      <option value="GCASH">GCash (Direct)</option>
                      <option value="MAYA">Maya (Direct)</option>
                      <option value="QRPH">QR Ph (Direct)</option>
                      <option value="BANK">Bank Account (Direct)</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={chLabel}
                      onChange={(e) => setChLabel(e.target.value)}
                      placeholder="Label (e.g., BDO Main)"
                      className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={chAccountName}
                      onChange={(e) => setChAccountName(e.target.value)}
                      placeholder="Account Name"
                      className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={chAccountNumber}
                      onChange={(e) => setChAccountNumber(e.target.value)}
                      placeholder="Account / Mobile No."
                      className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 font-mono text-xs text-white outline-none"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-[#0b0e15] px-3 py-2.5 text-xs text-slate-300">
                    <Upload className="h-3.5 w-3.5 text-[#e5b454]" />
                    <span>
                      {chQrImage
                        ? "Church QR Image Attached ✓"
                        : "Upload Church GCash / Bank QR Image (Optional)"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={addingChannel}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-[#090b10]"
                  >
                    {addingChannel && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Direct Account
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#141821] p-5 space-y-4">
                <h3 className="text-sm font-bold text-white">Giving Funds</h3>
                <div className="space-y-2">
                  {funds.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-xl border border-white/10 bg-[#0b0e15] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-white">{f.name}</p>
                        {f.goalAmount && (
                          <span className="text-[11px] font-bold text-[#e5b454]">
                            Goal: {formatCurrency(f.goalAmount)}
                          </span>
                        )}
                      </div>
                      {f.description && (
                        <p className="mt-0.5 text-[11px] text-slate-400">{f.description}</p>
                      )}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddFund}
                  className="space-y-3 border-t border-white/10 pt-4"
                >
                  <p className="text-xs font-bold text-[#e5b454]">+ Add Giving Fund</p>
                  <input
                    type="text"
                    required
                    value={fundName}
                    onChange={(e) => setFundName(e.target.value)}
                    placeholder="Fund name (e.g., Building Fund)"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none"
                  />
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={fundDesc}
                      onChange={(e) => setFundDesc(e.target.value)}
                      placeholder="Short description..."
                      className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none"
                    />
                    <input
                      type="number"
                      min="1"
                      value={fundGoal}
                      onChange={(e) => setFundGoal(e.target.value)}
                      placeholder="Goal amount PHP (optional)"
                      className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={addingFund}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-4 py-2 text-xs font-extrabold text-[#090b10]"
                  >
                    {addingFund && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Add Fund
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {activeTab === "members" && (
          <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
            <h2 className="mb-4 text-base font-bold text-white">
              Church Member Roles &amp; Permissions
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="pb-2.5 pr-4">Member</th>
                    <th className="pb-2.5 pr-4">QR Token</th>
                    <th className="pb-2.5 pr-4">Status</th>
                    <th className="pb-2.5 pr-4">Joined</th>
                    <th className="pb-2.5">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 pr-4">
                        <p className="font-bold text-white">{m.fullName}</p>
                        <p className="text-[11px] text-slate-400">{m.email}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-[#e5b454]">
                        {m.qrToken}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                          {m.memberStatus}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-slate-400">
                        {formatDate(m.joinedAt)}
                      </td>
                      <td className="py-3">
                        {permissions.canManageRoles ? (
                          <select
                            disabled={updatingMemberId === m.id}
                            value={m.role}
                            onChange={(e) => handleRoleChange(m.id, e.target.value)}
                            className="rounded-lg border border-white/15 bg-[#0b0e15] px-2.5 py-1.5 text-xs font-semibold text-white"
                          >
                            <option value="OWNER">Senior Pastor / Owner</option>
                            <option value="ADMIN">Church Admin</option>
                            <option value="TREASURER">Treasurer</option>
                            <option value="LEADER">Leader</option>
                            <option value="MEMBER">Member</option>
                          </select>
                        ) : (
                          <span className="font-semibold text-slate-300">
                            {ROLE_LABELS[m.role] || m.role}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW-ONLY CHURCH PROFILE & BRANDING FOR MEMBERS / NON-OWNERS */}
        {activeTab === "settings" && !permissions.canManageChurch && (
          <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-white/10 bg-[#141821]">
            <div className="relative h-40 w-full bg-gradient-to-br from-[#2b2113] via-[#1b1610] to-[#11151f]">
              {bannerUrl && (
                <img
                  src={bannerUrl}
                  alt={churchName}
                  className="h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#141821] via-transparent to-transparent" />
              <span className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/65 px-3 py-1 text-[10px] font-bold text-slate-200 backdrop-blur-md">
                View Only • Senior Pastor Only Can Edit
              </span>
            </div>

            <div className="space-y-5 px-6 pb-6 pt-2">
              <div className="flex items-end gap-4">
                <div className="-mt-12 rounded-full border-4 border-[#141821] bg-[#141821] shadow-xl">
                  <ChurchEmblem color={primaryColor} logoUrl={logoUrl} size={72} />
                </div>
                <div className="pb-1">
                  <h2 className="text-xl font-extrabold text-white">
                    {churchName}
                  </h2>
                  {tagline && (
                    <p className="text-xs italic text-[#e5b454]">{tagline}</p>
                  )}
                </div>
              </div>

              {description && (
                <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-4">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    About Our Church
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {description}
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                {vision && (
                  <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5b454]">
                      Vision
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs text-slate-200">
                      {vision}
                    </p>
                  </div>
                )}
                {mission && (
                  <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                      Mission
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs text-slate-200">
                      {mission}
                    </p>
                  </div>
                )}
                {churchGoal && (
                  <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                      Church Goal
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs text-slate-200">
                      {churchGoal}
                    </p>
                  </div>
                )}
                {coreValues && (
                  <div className="rounded-2xl border border-white/5 bg-[#0b0e15] p-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-purple-400">
                      Core Values
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs text-slate-200">
                      {coreValues}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#0b0e15] p-4 text-xs text-slate-300 sm:grid-cols-2">
                {serviceSchedule && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Service Schedule
                    </p>
                    <p className="mt-0.5 font-semibold text-white">
                      {serviceSchedule}
                    </p>
                  </div>
                )}
                {(address || city) && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Location
                    </p>
                    <p className="mt-0.5 font-semibold text-white">
                      {[address, city].filter(Boolean).join(", ")}
                    </p>
                  </div>
                )}
                {contactPhone && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Church Phone
                    </p>
                    <p className="mt-0.5 font-semibold text-white">
                      {contactPhone}
                    </p>
                  </div>
                )}
                {contactEmail && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Church Email
                    </p>
                    <p className="mt-0.5 font-semibold text-white">
                      {contactEmail}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "settings" && permissions.canManageChurch && (
          <form
            onSubmit={handleSaveSettings}
            className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#141821] p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-white">
              Church Identity, Branding &amp; Schedule
            </h2>
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-[#0b0e15] p-4">
              <ChurchEmblem color={primaryColor} logoUrl={logoUrl} size={64} />
              <div className="space-y-2">
                <p className="text-xs font-bold text-white">Church Logo</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#e5b454] px-3.5 py-2 text-xs font-extrabold text-[#090b10]">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Logo Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl(null)}
                      className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
                    >
                      Use Default Emblem
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Auto-compressed for fast loading on phones. Click Save Church Branding below.
                </p>
              </div>
            </div>

            {/* Church Cover Photo (Facebook-Style Banner) */}
            <div className="rounded-2xl border border-white/10 bg-[#0b0e15] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-white">
                    Church Cover Photo (Facebook-Style Home Banner)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Appears wide at the top of your Church Home Dashboard behind your logo.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#e5b454] px-3.5 py-2 text-xs font-extrabold text-[#090b10]">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Cover Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBannerUpload}
                      className="hidden"
                    />
                  </label>
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => setBannerUrl(null)}
                      className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              {bannerUrl ? (
                <img
                  src={bannerUrl}
                  alt="Church cover preview"
                  className="h-36 w-full rounded-xl border border-white/10 object-cover"
                />
              ) : (
                <div className="flex h-24 w-full items-center justify-center rounded-xl border border-dashed border-white/15 bg-gradient-to-r from-[#2b2113] via-[#1b1610] to-[#11151f] text-xs text-slate-400">
                  No cover photo uploaded yet — default warm gold theme banner will be shown
                </div>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Church Name
                </label>
                <input
                  type="text"
                  required
                  value={churchName}
                  onChange={(e) => setChurchName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Tagline
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  About the Church
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#e5b454]">
                  Church Vision
                </label>
                <textarea
                  rows={3}
                  value={vision}
                  onChange={(e) => setVision(e.target.value)}
                  placeholder="Write your church's Vision statement..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-400">
                  Church Mission
                </label>
                <textarea
                  rows={3}
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                  placeholder="Write your church's Mission statement..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-sky-400">
                  Church Goal / Annual Theme
                </label>
                <textarea
                  rows={3}
                  value={churchGoal}
                  onChange={(e) => setChurchGoal(e.target.value)}
                  placeholder="e.g., Multiply Life Groups, win souls, build next-gen leaders..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-400">
                  Core Values
                </label>
                <textarea
                  rows={3}
                  value={coreValues}
                  onChange={(e) => setCoreValues(e.target.value)}
                  placeholder="e.g., Faith • Love • Integrity • Excellence • Multiplication"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Primary Accent Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-white/10 bg-[#0b0e15]"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Secondary Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-white/10 bg-[#0b0e15]"
                  />
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Service Schedule
                </label>
                <input
                  type="text"
                  value={serviceSchedule}
                  onChange={(e) => setServiceSchedule(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-[#e5b454] px-5 py-2.5 text-xs font-extrabold text-[#090b10]"
            >
              {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Church Branding
            </button>
          </form>
        )}

        {activeTab === "audit" && (
          <div className="rounded-2xl border border-white/10 bg-[#141821] p-5">
            <h2 className="mb-3 text-base font-bold text-white">
              Church Security Audit Log
            </h2>
            <div className="space-y-2">
              {initialAuditLogs.length === 0 ? (
                <p className="text-xs text-slate-400">No audit entries recorded yet.</p>
              ) : (
                initialAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#0b0e15] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="rounded bg-[#e5b454]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#e5b454]">
                        {log.action}
                      </span>{" "}
                      <span className="text-slate-200">{log.details}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {log.actorName} • {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

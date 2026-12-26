"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  MessageSquarePlus,
  Phone,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import type { MailerStatus } from "@/lib/mailer";
import type { SmsGatewayStatus } from "@/lib/sms";
import {
  CUSTOM_MODULE_CATALOG,
  CustomModuleKey,
  CustomModulesConfig,
  parseCustomModules,
} from "@/lib/custom-modules";
import { buildPlans, getSubscriptionLifecycle } from "@/lib/plans";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDisplayEmail,
} from "@/lib/format";
import { ChurchEmblem } from "./ChurchEmblem";
import { ChangePasswordCard } from "./ChangePasswordCard";
import { PlatformPaymentSettings } from "./church-app/types";

type SuperTab =
  | "approvals"
  | "churches"
  | "users"
  | "requests"
  | "payments"
  | "revenue"
  | "security";

interface SuperChurch {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  primaryColor: string;
  planTier: string;
  billingCycle: string;
  planExpiresAt: string | null;
  isVerified: boolean;
  accountStatus: string;
  statusReason: string | null;
  customModules: CustomModulesConfig;
  memberCount: number;
  lifeGroupCount: number;
  createdAt: string;
}

interface SuperFeatureRequest {
  id: string;
  churchId: string;
  churchName: string;
  churchSlug: string;
  churchPlanTier: string;
  submittedByName: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  budgetNote: string | null;
  status: string;
  adminReply: string | null;
  createdAt: string;
}

interface SuperSub {
  id: string;
  churchId: string;
  churchName: string;
  churchSlug: string;
  churchCity: string | null;
  planTier: string;
  billingCycle: string;
  amount: number;
  discountPercent: number;
  status: string;
  paymentMethod: string;
  referenceNo: string | null;
  proofUrl: string | null;
  submittedByName: string | null;
  reviewNote: string | null;
  createdAt: string;
  expiresAt: string | null;
}

interface SuperUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isPlatformAdmin: boolean;
  accountStatus: string;
  statusReason: string | null;
  createdAt: string;
  churches: Array<{
    id: string;
    name: string;
    slug: string;
    role: string;
  }>;
}

interface SuperAdminClientProps {
  adminUser: { id: string; fullName: string; email: string };
  isUsingDefaultPassword?: boolean;
  mailerStatus: MailerStatus;
  smsStatus: SmsGatewayStatus;
  initialRequireUserApproval?: boolean;
  totalUsers: number;
  initialUsers: SuperUser[];
  initialChurches: SuperChurch[];
  initialSubscriptions: SuperSub[];
  initialSettings: PlatformPaymentSettings;
  initialFeatureRequests: SuperFeatureRequest[];
}

export function SuperAdminClient({
  adminUser,
  isUsingDefaultPassword = false,
  mailerStatus,
  smsStatus,
  initialRequireUserApproval = false,
  totalUsers,
  initialUsers,
  initialChurches,
  initialSubscriptions,
  initialSettings,
  initialFeatureRequests,
}: SuperAdminClientProps) {
  const [tab, setTab] = useState<SuperTab>("approvals");
  const [adminProfile, setAdminProfile] = useState(adminUser);
  const [userSearch, setUserSearch] = useState("");
  const [users, setUsers] = useState(initialUsers);
  const [userStatusFilter, setUserStatusFilter] = useState<
    "ALL" | "ACTIVE" | "PENDING" | "RESTRICTED" | "BLOCKED"
  >("ALL");
  const [requireUserApproval, setRequireUserApproval] = useState(
    initialRequireUserApproval
  );
  const [savingApprovalToggle, setSavingApprovalToggle] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [userModModal, setUserModModal] = useState<{
    user: SuperUser;
    nextStatus: "RESTRICTED" | "BLOCKED";
  } | null>(null);
  const [userModReason, setUserModReason] = useState("");
  const [deleteUserTarget, setDeleteUserTarget] = useState<SuperUser | null>(
    null
  );
  const [deletingUser, setDeletingUser] = useState(false);
  const [profileName, setProfileName] = useState(adminUser.fullName);
  const [profileEmail, setProfileEmail] = useState(adminUser.email);
  const [profilePw, setProfilePw] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testSmsPhone, setTestSmsPhone] = useState(
    initialSettings.gcashNumber || ""
  );
  const [sendingTestSms, setSendingTestSms] = useState(false);
  const [sendingBatchReminders, setSendingBatchReminders] = useState(false);
  const [defaultPwWarning, setDefaultPwWarning] = useState(isUsingDefaultPassword);
  const [churches, setChurches] = useState(initialChurches);
  const [subs, setSubs] = useState(initialSubscriptions);
  const [settings, setSettings] = useState(initialSettings);
  const [featureRequests, setFeatureRequests] = useState(initialFeatureRequests);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>(
    Object.fromEntries(
      initialFeatureRequests.map((r) => [r.id, r.adminReply ?? ""])
    )
  );
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>(
    Object.fromEntries(initialFeatureRequests.map((r) => [r.id, r.status]))
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPricing, setSavingPricing] = useState(false);
  const [churchFilter, setChurchFilter] = useState<"ALL" | "ACTIVE" | "FROZEN" | "ARCHIVED">("ALL");
  const [statusModalTarget, setStatusModalTarget] = useState<{
    church: SuperChurch;
    nextStatus: "FROZEN" | "ARCHIVED";
  } | null>(null);
  const [statusReasonDraft, setStatusReasonDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SuperChurch | null>(null);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState("");
  const [sendFinalBackupOnDelete, setSendFinalBackupOnDelete] = useState(true);
  const [deletingChurch, setDeletingChurch] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingSubs = subs.filter((s) => s.status === "PENDING");
  const newRequestsCount = featureRequests.filter((r) => r.status === "NEW").length;
  const approvedRevenue = subs
    .filter((s) => s.status === "ACTIVE" || s.status === "SUPERSEDED")
    .reduce((acc, s) => acc + s.amount, 0);

  const basicCount = churches.filter((c) => c.planTier === "BASIC").length;
  const advanceCount = churches.filter((c) => c.planTier === "ADVANCE").length;
  const proCount = churches.filter((c) => c.planTier === "PRO").length;

  function showNotice(msg: string) {
    setError(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  }

  async function handleReviewSub(sub: SuperSub, action: "APPROVE" | "REJECT") {
    setBusyId(sub.id);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/subscriptions/${sub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewNote:
            action === "APPROVE"
              ? `Approved by ${adminUser.fullName}`
              : "Payment reference could not be verified. Please contact support.",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to process review.");
      } else {
        setSubs((prev) =>
          prev.map((item) => {
            if (item.id === sub.id) {
              return {
                ...item,
                status: data.record.status,
                reviewNote: data.record.reviewNote,
                expiresAt: data.record.expiresAt,
              };
            }
            if (
              action === "APPROVE" &&
              item.churchId === sub.churchId &&
              item.status === "ACTIVE"
            ) {
              return { ...item, status: "SUPERSEDED" };
            }
            return item;
          })
        );

        if (action === "APPROVE" && data.church) {
          setChurches((prev) =>
            prev.map((c) =>
              c.id === sub.churchId
                ? {
                    ...c,
                    planTier: data.church.planTier,
                    billingCycle: data.church.billingCycle,
                    planExpiresAt: data.church.planExpiresAt,
                    isVerified: data.church.isVerified,
                  }
                : c
            )
          );
          showNotice(
            `Approved! ${sub.churchName} is now active on ${sub.planTier} (${sub.billingCycle}).`
          );
        } else {
          showNotice(`Rejected upgrade request for ${sub.churchName}.`);
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleChurchPatch(
    churchId: string,
    patch: {
      isVerified?: boolean;
      planTier?: string;
      billingCycle?: string;
      accountStatus?: "ACTIVE" | "FROZEN" | "ARCHIVED";
      statusReason?: string | null;
      customModules?: Partial<CustomModulesConfig>;
    }
  ) {
    setBusyId(churchId);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/churches/${churchId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update church.");
      } else {
        setChurches((prev) =>
          prev.map((c) =>
            c.id === churchId
              ? {
                  ...c,
                  isVerified: data.church.isVerified,
                  planTier: data.church.planTier,
                  billingCycle: data.church.billingCycle,
                  planExpiresAt: data.church.planExpiresAt,
                  accountStatus: data.church.accountStatus,
                  statusReason: data.church.statusReason,
                  customModules: parseCustomModules(data.church.customModules),
                }
              : c
          )
        );
        showNotice(
          patch.accountStatus
            ? `${data.church.name} is now ${data.church.accountStatus}.`
            : `Updated ${data.church.name}.`
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveFeatureRequest(reqItem: SuperFeatureRequest) {
    setBusyId(reqItem.id);
    setError(null);
    try {
      const nextStatus = statusDrafts[reqItem.id] || reqItem.status;
      const nextReply = replyDrafts[reqItem.id] ?? "";
      const res = await fetch(`/api/super-admin/feature-requests/${reqItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          adminReply: nextReply,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update feature request.");
      } else if (data.request) {
        setFeatureRequests((prev) =>
          prev.map((item) =>
            item.id === reqItem.id
              ? {
                  ...item,
                  status: data.request.status,
                  adminReply: data.request.adminReply,
                }
              : item
          )
        );
        showNotice(
          `Updated "${reqItem.title}" for ${reqItem.churchName} → ${data.request.status}.`
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      const res = await fetch("/api/platform/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save platform accounts.");
      } else {
        setSettings(data.settings);
        showNotice(
          "Saved! All church subscription checkouts now display your updated receiving accounts."
        );
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSavePricing(e: React.FormEvent) {
    e.preventDefault();
    setSavingPricing(true);
    setError(null);
    try {
      const res = await fetch("/api/platform/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          basicFreeMonths: Number(settings.basicFreeMonths),
          advanceMonthlyPrice: Number(settings.advanceMonthlyPrice),
          proMonthlyPrice: Number(settings.proMonthlyPrice),
          yearlyDiscountPercent: Number(settings.yearlyDiscountPercent),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save plan pricing.");
      } else {
        setSettings(data.settings);
        showNotice(
          `Plan pricing saved! Advance: ₱${data.settings.advanceMonthlyPrice}/mo, Pro: ₱${data.settings.proMonthlyPrice}/mo (${data.settings.yearlyDiscountPercent}% off Yearly).`
        );
      }
    } finally {
      setSavingPricing(false);
    }
  }

  async function handleUpdateAdminProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: profileName,
          email: profileEmail,
          currentPassword: profilePw,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update Super Admin email/name.");
      } else if (data.user) {
        setAdminProfile(data.user);
        setUsers((prev) =>
          prev.map((u) =>
            u.id === data.user.id
              ? { ...u, fullName: data.user.fullName, email: data.user.email }
              : u
          )
        );
        setProfilePw("");
        showNotice(
          `Super Admin email updated to ${data.user.email}. System alerts will now go to this email.`
        );
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSendTestEmail() {
    setSendingTestEmail(true);
    setError(null);
    try {
      const res = await fetch("/api/super-admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: adminProfile.email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send test email.");
      } else {
        showNotice(
          data.message || `Test email sent to ${adminProfile.email}!`
        );
      }
    } finally {
      setSendingTestEmail(false);
    }
  }

  async function handleSendRenewalReminders(churchId?: string) {
    if (churchId) {
      setBusyId(`remind-${churchId}`);
    } else {
      setSendingBatchReminders(true);
    }
    setError(null);
    try {
      const res = await fetch("/api/super-admin/churches/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          churchId ? { churchId, force: true } : { force: false }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send renewal reminder.");
      } else {
        showNotice(data.message || "Renewal reminder sent.");
      }
    } finally {
      setBusyId(null);
      setSendingBatchReminders(false);
    }
  }

  async function handleSendTestSms(e: React.FormEvent) {
    e.preventDefault();
    setSendingTestSms(true);
    setError(null);
    try {
      const res = await fetch("/api/super-admin/test-sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: testSmsPhone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send test SMS.");
        return;
      }
      showNotice(data.message || "Test SMS sent!");
    } finally {
      setSendingTestSms(false);
    }
  }

  async function handleToggleRequireUserApproval() {
    setSavingApprovalToggle(true);
    setError(null);
    const nextVal = !requireUserApproval;
    try {
      const res = await fetch("/api/platform/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requireUserApproval: nextVal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update approval setting.");
      } else {
        setRequireUserApproval(nextVal);
        showNotice(
          nextVal
            ? "New User Approval is now ON — all newly registered accounts must be approved by you before signing in!"
            : "New User Approval is now OFF — new users become Active immediately (and you still receive Gmail alerts)."
        );
      }
    } finally {
      setSavingApprovalToggle(false);
    }
  }

  async function handleUpdateUserStatus(
    targetUser: SuperUser,
    nextStatus: "ACTIVE" | "PENDING" | "RESTRICTED" | "BLOCKED",
    reason?: string | null
  ) {
    setBusyUserId(targetUser.id);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/users/${targetUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountStatus: nextStatus,
          statusReason: reason || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update user status.");
      } else {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === targetUser.id
              ? {
                  ...u,
                  accountStatus: nextStatus,
                  statusReason: nextStatus === "ACTIVE" ? null : reason || null,
                }
              : u
          )
        );
        showNotice(data.message || "User status updated.");
      }
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleConfirmDeleteUser() {
    if (!deleteUserTarget) return;
    setDeletingUser(true);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/users/${deleteUserTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not delete user.");
      } else {
        setUsers((prev) => prev.filter((u) => u.id !== deleteUserTarget.id));
        showNotice(data.message || `Deleted user "${deleteUserTarget.fullName}".`);
        setDeleteUserTarget(null);
      }
    } finally {
      setDeletingUser(false);
    }
  }

  async function handleConfirmDeleteChurch(e: React.FormEvent) {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeletingChurch(true);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/churches/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmSlug: deleteConfirmSlug.trim(),
          sendFinalBackup: sendFinalBackupOnDelete,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not delete church.");
      } else {
        setChurches((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        setSubs((prev) => prev.filter((s) => s.churchId !== deleteTarget.id));
        setFeatureRequests((prev) =>
          prev.filter((r) => r.churchId !== deleteTarget.id)
        );
        setUsers((prev) =>
          prev.map((u) => ({
            ...u,
            churches: u.churches.filter((ch) => ch.id !== deleteTarget.id),
          }))
        );
        showNotice(data.message || `Deleted "${deleteTarget.name}".`);
        setDeleteTarget(null);
        setDeleteConfirmSlug("");
      }
    } finally {
      setDeletingChurch(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090b10] pb-14 text-slate-100">
      {/* Header */}
      <header className="border-b border-white/10 bg-[#0d1017]">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#e5b454]" />
                Platform Hub
              </Link>
              <ChurchEmblem color="#e5b454" size={34} />
              <div>
                <h1 className="flex items-center gap-2 text-base font-extrabold text-white sm:text-lg">
                  <Crown className="h-4 w-4 text-[#e5b454]" />
                  Platform Super Admin Dashboard
                </h1>
                <p className="text-xs text-slate-400">
                  App Owner: <strong className="text-[#e5b454]">{adminProfile.fullName}</strong>{" "}
                  ({adminProfile.email})
                </p>
              </div>
            </div>
          </div>

          {/* Super Admin Tabs */}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => setTab("approvals")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "approvals"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Upgrade Approvals
              {pendingSubs.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    tab === "approvals"
                      ? "bg-[#090b10] text-[#e5b454]"
                      : "bg-amber-400 text-[#090b10]"
                  }`}
                >
                  {pendingSubs.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setTab("churches")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "churches"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              All Churches ({churches.length})
            </button>

            <button
              onClick={() => setTab("users")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "users"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Users ({totalUsers})
            </button>

            <button
              onClick={() => setTab("requests")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "requests"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Feature Requests
              {newRequestsCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    tab === "requests"
                      ? "bg-[#090b10] text-[#e5b454]"
                      : "bg-amber-400 text-[#090b10]"
                  }`}
                >
                  {newRequestsCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setTab("payments")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "payments"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              My Payment Accounts
            </button>

            <button
              onClick={() => setTab("revenue")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "revenue"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Revenue &amp; Plan Mix
            </button>

            <button
              onClick={() => setTab("security")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === "security"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : defaultPwWarning
                    ? "border border-rose-500/50 bg-rose-500/15 text-rose-300"
                    : "bg-[#141821] text-slate-300 hover:bg-white/10"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Security
              {defaultPwWarning && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  !
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        {defaultPwWarning && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-500/50 bg-rose-500/15 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div className="text-xs">
                <p className="font-extrabold text-rose-200">
                  Security Action Required: Default Super Admin Password Detected
                </p>
                <p className="mt-0.5 text-rose-200/80">
                  You are still using the initial default password. Change your Super Admin
                  password now before sharing ChurchOne publicly.
                </p>
              </div>
            </div>
            <button
              onClick={() => setTab("security")}
              className="shrink-0 rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400"
            >
              Change Password Now
            </button>
          </div>
        )}
        {/* Top Platform KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setTab("churches")}
            className="rounded-2xl bg-gradient-to-br from-[#b47d2a] to-[#7c561a] p-5 text-left text-white transition hover:brightness-110"
          >
            <div className="flex items-center justify-between text-xs text-amber-100">
              <span>Registered Churches</span>
              <Building2 className="h-4 w-4" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">{churches.length}</p>
            <p className="mt-1 text-[11px] text-amber-100/80">
              {basicCount} Basic • {advanceCount} Advance • {proCount} Pro
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTab("revenue")}
            className="rounded-2xl bg-gradient-to-br from-[#128a53] to-[#0b6139] p-5 text-left text-white transition hover:brightness-110"
          >
            <div className="flex items-center justify-between text-xs text-emerald-100">
              <span>Verified Subscription Revenue</span>
              <TrendingUp className="h-4 w-4" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">
              {formatCurrency(approvedRevenue)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-100/80">
              Direct platform subscription income
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTab("approvals")}
            className="rounded-2xl bg-gradient-to-br from-[#b43043] to-[#7e1f2d] p-5 text-left text-white transition hover:brightness-110"
          >
            <div className="flex items-center justify-between text-xs text-rose-100">
              <span>Pending Upgrade Approvals</span>
              <Clock className="h-4 w-4" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">{pendingSubs.length}</p>
            <p className="mt-1 text-[11px] text-rose-100/80">
              Awaiting your GCash/Bank verification
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTab("users")}
            className="rounded-2xl bg-gradient-to-br from-[#2354a8] to-[#1a3e7d] p-5 text-left text-white transition hover:brightness-110"
          >
            <div className="flex items-center justify-between text-xs text-blue-100">
              <span>Total Platform Users</span>
              <Users className="h-4 w-4" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">{totalUsers}</p>
            <p className="mt-1 text-[11px] text-blue-100/80">
              Click to view all accounts →
            </p>
          </button>
        </div>

        {notice && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-300">
            {error}
          </div>
        )}

        {/* TAB 1: SUBSCRIPTION UPGRADE APPROVAL QUEUE */}
        {tab === "approvals" && (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white">
                Subscription Upgrade Approval Queue
              </h2>
              <p className="text-xs text-slate-400">
                Verify GCash, Maya, or Bank transfer references sent by churches, then click{" "}
                <strong className="text-emerald-400">Approve &amp; Activate</strong> to unlock
                their Advance or Pro features instantly.
              </p>
            </div>

            {subs.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                No subscription requests yet.
              </p>
            ) : (
              <div className="space-y-3">
                {subs.map((s) => (
                  <div
                    key={s.id}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                      s.status === "PENDING"
                        ? "border-[#e5b454]/50 bg-[#1b1710]"
                        : "border-white/10 bg-[#0b0e15]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/c/${s.churchSlug}`}
                          className="text-sm font-extrabold text-white hover:text-[#e5b454]"
                        >
                          {s.churchName}
                        </Link>
                        <span className="rounded-md bg-[#e5b454]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#e5b454]">
                          {s.planTier} • {s.billingCycle}
                        </span>
                        {s.discountPercent > 0 && (
                          <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                            {s.discountPercent}% OFF
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            s.status === "PENDING"
                              ? "bg-amber-400 text-[#090b10]"
                              : s.status === "ACTIVE"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : s.status === "REJECTED"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-white/10 text-slate-400"
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300">
                        Amount:{" "}
                        <strong className="font-mono text-[#e5b454]">
                          {formatCurrency(s.amount)}
                        </strong>{" "}
                        via <strong>{s.paymentMethod}</strong>
                        {s.referenceNo ? (
                          <>
                            {" "}
                            • Ref:{" "}
                            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white">
                              {s.referenceNo}
                            </code>
                          </>
                        ) : null}
                      </p>

                      <p className="text-[11px] text-slate-400">
                        Submitted {formatDateTime(s.createdAt)}
                        {s.submittedByName ? ` by ${s.submittedByName}` : ""}
                        {s.expiresAt ? ` • Active until ${formatDate(s.expiresAt)}` : ""}
                      </p>

                      {s.proofUrl && (
                        <a
                          href={s.proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs font-bold text-[#e5b454] underline"
                        >
                          View Uploaded Payment Receipt Screenshot
                        </a>
                      )}
                    </div>

                    {s.status === "PENDING" && (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          disabled={busyId === s.id}
                          onClick={() => handleReviewSub(s, "APPROVE")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-[#090b10] shadow-md hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {busyId === s.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Approve &amp; Activate
                        </button>
                        <button
                          disabled={busyId === s.id}
                          onClick={() => handleReviewSub(s, "REJECT")}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-3 py-2.5 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ALL CHURCHES DIRECTORY & OVERRIDES */}
        {tab === "churches" && (() => {
          const activeChCount = churches.filter((c) => c.accountStatus === "ACTIVE").length;
          const frozenChCount = churches.filter((c) => c.accountStatus === "FROZEN").length;
          const archivedChCount = churches.filter((c) => c.accountStatus === "ARCHIVED").length;
          const visibleChurches =
            churchFilter === "ALL"
              ? churches
              : churches.filter((c) => c.accountStatus === churchFilter);

          return (
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  All Registered Churches on {settings.platformName}
                </h2>
                <p className="text-[11px] text-slate-400">
                  Manage plans, custom add-ons, or Freeze, Archive, Restore, and Delete church accounts.
                </p>
              </div>
              <button
                type="button"
                disabled={sendingBatchReminders || churches.length === 0}
                onClick={() => handleSendRenewalReminders()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/10 px-3.5 py-2 text-xs font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20 disabled:opacity-50"
              >
                {sendingBatchReminders ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="h-3.5 w-3.5" />
                )}
                Send Due Renewal Reminders
              </button>
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "ALL", label: `All (${churches.length})` },
                  { id: "ACTIVE", label: `Active (${activeChCount})` },
                  { id: "FROZEN", label: `Frozen (${frozenChCount})` },
                  { id: "ARCHIVED", label: `Archived (${archivedChCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setChurchFilter(f.id)}
                  className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                    churchFilter === f.id
                      ? "bg-[#e5b454] text-[#090b10]"
                      : "bg-[#0b0e15] text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {visibleChurches.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                No churches in this filter.
              </p>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="pb-2.5 pr-4">Church</th>
                    <th className="pb-2.5 pr-4">Members / Groups</th>
                    <th className="pb-2.5 pr-4">Subscription Status</th>
                    <th className="pb-2.5 pr-4">Verified Badge</th>
                    <th className="pb-2.5 pr-4">Plan Override</th>
                    <th className="pb-2.5 pr-4">Exclusive Custom Add-Ons</th>
                    <th className="pb-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {visibleChurches.map((c) => {
                    const lc = getSubscriptionLifecycle(c.planExpiresAt);
                    return (
                    <tr key={c.id}>
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <ChurchEmblem color={c.primaryColor} size={28} />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-white">{c.name}</p>
                              {c.accountStatus === "FROZEN" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[9px] font-extrabold uppercase text-sky-300">
                                  <Snowflake className="h-2.5 w-2.5" /> Frozen
                                </span>
                              )}
                              {c.accountStatus === "ARCHIVED" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[9px] font-extrabold uppercase text-amber-300">
                                  <Archive className="h-2.5 w-2.5" /> Archived
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-slate-400">
                              /c/{c.slug} {c.city ? `• ${c.city}` : ""}
                            </p>
                            {c.statusReason && c.accountStatus !== "ACTIVE" && (
                              <p className="mt-0.5 text-[10px] italic text-slate-400">
                                Note: {c.statusReason}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-slate-300">
                        {c.memberCount} members • {c.lifeGroupCount} groups
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              lc.state === "LOCKED"
                                ? "bg-rose-500/20 text-rose-300"
                                : lc.state === "GRACE_PERIOD"
                                  ? "bg-orange-500/20 text-orange-300"
                                  : lc.state === "EXPIRING_SOON"
                                    ? "bg-amber-400/20 text-amber-300"
                                    : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {lc.state === "LOCKED"
                              ? "LOCKED"
                              : lc.state === "GRACE_PERIOD"
                                ? `GRACE (${lc.graceDaysLeft}d)`
                                : lc.state === "EXPIRING_SOON"
                                  ? `EXPIRING (${lc.daysRemaining}d)`
                                  : lc.daysRemaining !== null
                                    ? `ACTIVE (${lc.daysRemaining}d)`
                                    : "ACTIVE"}
                          </span>
                          {c.planExpiresAt && (
                            <p className="text-[10px] text-slate-400">
                              Exp: {formatDate(c.planExpiresAt)}
                            </p>
                          )}
                          <button
                            type="button"
                            disabled={busyId === `remind-${c.id}`}
                            onClick={() => handleSendRenewalReminders(c.id)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-[#e5b454] hover:underline disabled:opacity-50"
                          >
                            {busyId === `remind-${c.id}` ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <Send className="h-2.5 w-2.5" />
                            )}
                            Remind Email
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <button
                          disabled={busyId === c.id}
                          onClick={() =>
                            handleChurchPatch(c.id, { isVerified: !c.isVerified })
                          }
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold transition ${
                            c.isVerified
                              ? "bg-[#e5b454]/20 text-[#e5b454]"
                              : "bg-white/10 text-slate-400 hover:text-white"
                          }`}
                        >
                          <BadgeCheck className="h-3.5 w-3.5" />
                          {c.isVerified ? "Verified" : "Unverified"}
                        </button>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-1.5">
                          <select
                            disabled={busyId === c.id}
                            value={c.planTier}
                            onChange={(e) =>
                              handleChurchPatch(c.id, {
                                planTier: e.target.value,
                                billingCycle: c.billingCycle,
                              })
                            }
                            className="rounded-lg border border-white/15 bg-[#0b0e15] px-2 py-1 text-xs font-bold text-white"
                          >
                            <option value="BASIC">BASIC (Free)</option>
                            <option value="ADVANCE">ADVANCE</option>
                            <option value="PRO">PRO</option>
                          </select>
                          {c.planTier !== "BASIC" && (
                            <select
                              disabled={busyId === c.id}
                              value={c.billingCycle}
                              onChange={(e) =>
                                handleChurchPatch(c.id, {
                                  planTier: c.planTier,
                                  billingCycle: e.target.value,
                                })
                              }
                              className="rounded-lg border border-white/15 bg-[#0b0e15] px-2 py-1 text-xs font-bold text-[#e5b454]"
                            >
                              <option value="MONTHLY">MONTHLY</option>
                              <option value="YEARLY">YEARLY (-30%)</option>
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap gap-1.5">
                          {CUSTOM_MODULE_CATALOG.map((mod) => {
                            const enabled = c.customModules[mod.key];
                            return (
                              <button
                                key={mod.key}
                                disabled={busyId === c.id}
                                title={mod.description}
                                onClick={() =>
                                  handleChurchPatch(c.id, {
                                    customModules: {
                                      [mod.key as CustomModuleKey]: !enabled,
                                    },
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold transition ${
                                  enabled
                                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                                    : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                                }`}
                              >
                                <Sparkles className="h-2.5 w-2.5" />
                                {mod.shortLabel}: {enabled ? "ON" : "OFF"}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/c/${c.slug}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e5b454]/30 bg-[#e5b454]/10 px-2.5 py-1 text-[11px] font-bold text-[#e5b454] hover:bg-[#e5b454]/20"
                          >
                            Open <ExternalLink className="h-3 w-3" />
                          </Link>
                          <a
                            href={`/api/churches/${c.slug}/backup`}
                            title="Download full church backup (.json)"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/10"
                          >
                            <Download className="h-3 w-3" />
                            Backup
                          </a>

                          {c.accountStatus === "FROZEN" ? (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() =>
                                handleChurchPatch(c.id, {
                                  accountStatus: "ACTIVE",
                                  statusReason: null,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Unfreeze
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => {
                                setStatusModalTarget({
                                  church: c,
                                  nextStatus: "FROZEN",
                                });
                                setStatusReasonDraft(c.statusReason || "");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20"
                            >
                              <Snowflake className="h-3 w-3" />
                              Freeze
                            </button>
                          )}

                          {c.accountStatus === "ARCHIVED" ? (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() =>
                                handleChurchPatch(c.id, {
                                  accountStatus: "ACTIVE",
                                  statusReason: null,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => {
                                setStatusModalTarget({
                                  church: c,
                                  nextStatus: "ARCHIVED",
                                });
                                setStatusReasonDraft(c.statusReason || "");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                            >
                              <Archive className="h-3 w-3" />
                              Archive
                            </button>
                          )}

                          <button
                            type="button"
                            title="Permanently delete church workspace"
                            onClick={() => {
                              setDeleteTarget(c);
                              setDeleteConfirmSlug("");
                              setSendFinalBackupOnDelete(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>
          );
        })()}

        {/* TAB 2A: ALL PLATFORM USERS DIRECTORY */}
        {tab === "users" && (() => {
          const q = userSearch.trim().toLowerCase();
          const pendingUsersCount = users.filter(
            (u) => u.accountStatus === "PENDING"
          ).length;
          const activeUsersCount = users.filter(
            (u) => u.accountStatus === "ACTIVE"
          ).length;
          const restrictedUsersCount = users.filter(
            (u) => u.accountStatus === "RESTRICTED"
          ).length;
          const blockedUsersCount = users.filter(
            (u) => u.accountStatus === "BLOCKED"
          ).length;

          const filteredUsers = users.filter((u) => {
            if (
              userStatusFilter !== "ALL" &&
              u.accountStatus !== userStatusFilter
            ) {
              return false;
            }
            if (!q) return true;
            return (
              u.fullName.toLowerCase().includes(q) ||
              u.email.toLowerCase().includes(q) ||
              (u.phone || "").toLowerCase().includes(q) ||
              u.churches.some((c) => c.name.toLowerCase().includes(q))
            );
          });

          return (
            <div className="space-y-4 rounded-3xl border border-white/10 bg-[#141821] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-white">
                    <Users className="h-4 w-4 text-[#e5b454]" />
                    All Platform Users ({users.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Approve, restrict, block, or delete user accounts. You also receive an automatic Gmail alert to{" "}
                    <strong className="text-[#e5b454]">{adminProfile.email}</strong> whenever a new user signs up!
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, phone, church..."
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
              </div>

              {/* Require Super Admin Approval Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5b454]/30 bg-[#1a160f] px-4 py-3 text-xs">
                <div>
                  <p className="font-extrabold text-white">
                    Require Platform Admin Approval for Every New Sign-Up
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    When <strong>ON</strong>, every newly created user starts as <strong>PENDING</strong> and cannot sign in until you click <strong>Approve</strong> below.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingApprovalToggle}
                  onClick={handleToggleRequireUserApproval}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition disabled:opacity-60 ${
                    requireUserApproval
                      ? "bg-emerald-500 text-[#090b10]"
                      : "border border-white/15 bg-[#0b0e15] text-slate-300 hover:border-[#e5b454]"
                  }`}
                >
                  {savingApprovalToggle && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {requireUserApproval ? "Approval Gate: ON" : "Approval Gate: OFF"}
                </button>
              </div>

              {/* Status Filter Pills */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "ALL", label: `All (${users.length})` },
                    { id: "PENDING", label: `Pending Approval (${pendingUsersCount})` },
                    { id: "ACTIVE", label: `Active (${activeUsersCount})` },
                    { id: "RESTRICTED", label: `Restricted (${restrictedUsersCount})` },
                    { id: "BLOCKED", label: `Blocked (${blockedUsersCount})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setUserStatusFilter(pill.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                      userStatusFilter === pill.id
                        ? "bg-[#e5b454] text-[#090b10]"
                        : pill.id === "PENDING" && pendingUsersCount > 0
                          ? "border border-[#e5b454] bg-[#e5b454]/15 text-[#e5b454]"
                          : "border border-white/10 bg-[#0b0e15] text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {filteredUsers.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                  No users match this filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                      <tr>
                        <th className="pb-2.5 pr-4">User</th>
                        <th className="pb-2.5 pr-4">Contact</th>
                        <th className="pb-2.5 pr-4">Status</th>
                        <th className="pb-2.5 pr-4">Churches</th>
                        <th className="pb-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3.5 pr-4">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e5b454]/20 text-[11px] font-extrabold text-[#e5b454]">
                                {u.fullName.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-bold text-white">{u.fullName}</p>
                                <p className="text-[10px] text-slate-500">
                                  Joined {formatDate(u.createdAt)}
                                </p>
                                {u.isPlatformAdmin && (
                                  <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-[#e5b454]/20 px-2 py-0.5 text-[9px] font-extrabold uppercase text-[#e5b454]">
                                    <Crown className="h-2.5 w-2.5" /> Super Admin
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 pr-4">
                            {formatDisplayEmail(u.email) ? (
                              <p className="font-mono text-slate-200">
                                {formatDisplayEmail(u.email)}
                              </p>
                            ) : (
                              <p className="text-[11px] italic text-slate-500">
                                Phone-only account
                              </p>
                            )}
                            {u.phone && (
                              <p className="font-mono text-[11px] text-[#e5b454]">
                                {u.phone}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                u.accountStatus === "ACTIVE"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : u.accountStatus === "PENDING"
                                    ? "bg-amber-400/20 text-amber-300"
                                    : u.accountStatus === "RESTRICTED"
                                      ? "bg-orange-500/20 text-orange-300"
                                      : "bg-rose-500/20 text-rose-300"
                              }`}
                            >
                              {u.accountStatus}
                            </span>
                            {u.statusReason && (
                              <p className="mt-1 max-w-[180px] truncate text-[10px] text-slate-400">
                                {u.statusReason}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 pr-4">
                            {u.churches.length === 0 ? (
                              <span className="text-[11px] text-slate-500">
                                {u.isPlatformAdmin ? "Platform Owner (All)" : "No church yet"}
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {u.churches.map((ch) => (
                                  <Link
                                    key={`${u.id}-${ch.id}`}
                                    href={`/c/${ch.slug}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0b0e15] px-2.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-[#e5b454]/50"
                                  >
                                    <span>{ch.name}</span>
                                    <span className="text-[#e5b454]">• {ch.role}</span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 text-right">
                            {u.isPlatformAdmin ? (
                              <span className="text-[10px] font-bold text-slate-500">
                                Protected
                              </span>
                            ) : (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {u.accountStatus !== "ACTIVE" && (
                                  <button
                                    type="button"
                                    disabled={busyUserId === u.id}
                                    onClick={() =>
                                      handleUpdateUserStatus(u, "ACTIVE")
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[10px] font-extrabold text-[#090b10] hover:bg-emerald-400 disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {u.accountStatus === "PENDING"
                                      ? "Approve"
                                      : "Activate"}
                                  </button>
                                )}

                                {u.accountStatus !== "RESTRICTED" && (
                                  <button
                                    type="button"
                                    disabled={busyUserId === u.id}
                                    onClick={() => {
                                      setUserModModal({
                                        user: u,
                                        nextStatus: "RESTRICTED",
                                      });
                                      setUserModReason(u.statusReason || "");
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                                    title="Restrict posting & church creation"
                                  >
                                    <AlertTriangle className="h-3 w-3" />
                                    Restrict
                                  </button>
                                )}

                                {u.accountStatus !== "BLOCKED" && (
                                  <button
                                    type="button"
                                    disabled={busyUserId === u.id}
                                    onClick={() => {
                                      setUserModModal({
                                        user: u,
                                        nextStatus: "BLOCKED",
                                      });
                                      setUserModReason(u.statusReason || "");
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                                    title="Block account & sign out immediately"
                                  >
                                    <Ban className="h-3 w-3" />
                                    Block
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={busyUserId === u.id}
                                  onClick={() => setDeleteUserTarget(u)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0b0e15] px-2 py-1.5 text-[10px] font-bold text-slate-400 hover:border-rose-500/50 hover:text-rose-400 disabled:opacity-50"
                                  title="Delete user permanently"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB 2B: CUSTOM FEATURE REQUESTS INBOX */}
        {tab === "requests" && (
          <div className="space-y-4 rounded-3xl border border-white/10 bg-[#141821] p-5">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Sparkles className="h-4 w-4 text-[#e5b454]" />
                Custom Feature Requests &amp; Church Suggestions
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                When a church requests a custom module or special upgrade just for their own system,
                it appears here. You can reply, track progress, and toggle their Exclusive Custom
                Add-Ons individually in the <strong className="text-white">All Churches</strong> tab.
              </p>
            </div>

            {featureRequests.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                No custom feature requests submitted by churches yet.
              </p>
            ) : (
              <div className="space-y-4">
                {featureRequests.map((r) => (
                  <div
                    key={r.id}
                    className={`space-y-3 rounded-2xl border p-4 ${
                      r.status === "NEW"
                        ? "border-[#e5b454]/50 bg-[#1b1710]"
                        : "border-white/10 bg-[#0b0e15]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/c/${r.churchSlug}`}
                            className="text-xs font-extrabold text-[#e5b454] hover:underline"
                          >
                            {r.churchName}
                          </Link>
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            {r.churchPlanTier}
                          </span>
                          <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                            {r.category.replace("_", " ")}
                          </span>
                          {r.priority === "URGENT" && (
                            <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-extrabold text-rose-300">
                              URGENT
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-sm font-extrabold text-white">
                          {r.title}
                        </h3>
                        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                          {r.description}
                        </p>
                        {r.budgetNote && (
                          <p className="mt-1 text-[11px] text-amber-200/80">
                            Church Note: {r.budgetNote}
                          </p>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {formatDateTime(r.createdAt)} • by {r.submittedByName}
                      </p>
                    </div>

                    <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                          Status
                        </label>
                        <select
                          value={statusDrafts[r.id] || r.status}
                          onChange={(e) =>
                            setStatusDrafts((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-white/15 bg-[#141821] px-2.5 py-2 text-xs font-bold text-white"
                        >
                          <option value="NEW">NEW</option>
                          <option value="REVIEWING">REVIEWING</option>
                          <option value="IN_PROGRESS">IN PROGRESS</option>
                          <option value="DELIVERED">DELIVERED</option>
                          <option value="DECLINED">DECLINED</option>
                        </select>
                      </div>
                      <div className="sm:col-span-7">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                          Reply to Pastor / Church Admin
                        </label>
                        <input
                          type="text"
                          value={replyDrafts[r.id] ?? ""}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          placeholder="e.g., Sermons Hub activated for your church! Check More → Sermons."
                          className="w-full rounded-xl border border-white/15 bg-[#141821] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                        />
                      </div>
                      <div className="flex items-end sm:col-span-2">
                        <button
                          disabled={busyId === r.id}
                          onClick={() => handleSaveFeatureRequest(r)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-2 text-xs font-extrabold text-[#090b10] disabled:opacity-50"
                        >
                          {busyId === r.id && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Save Reply
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PLATFORM OWNER'S OWN RECEIVING ACCOUNTS */}
        {tab === "payments" && (
          <form
            onSubmit={handleSaveSettings}
            className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-white">
                Platform Subscription Receiving Accounts (App Owner)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                These are <strong>YOUR accounts</strong> where churches send subscription payments
                for Advance &amp; Pro upgrades. (Completely separate from each church&apos;s own
                direct giving accounts!)
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Platform Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={settings.platformName}
                  onChange={(e) =>
                    setSettings({ ...settings, platformName: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  GCash Account Name <span className="font-normal text-slate-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={settings.gcashName}
                  onChange={(e) => setSettings({ ...settings, gcashName: e.target.value })}
                  placeholder="Leave blank to hide GCash"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  GCash Number <span className="font-normal text-slate-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={settings.gcashNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, gcashNumber: e.target.value })
                  }
                  placeholder="e.g., 0917-000-8899"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-sm text-[#e5b454] outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Maya Account Name <span className="font-normal text-slate-500">(Optional — leave blank to hide)</span>
                </label>
                <input
                  type="text"
                  value={settings.mayaName}
                  onChange={(e) => setSettings({ ...settings, mayaName: e.target.value })}
                  placeholder="Leave blank if not active yet"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Maya Number <span className="font-normal text-slate-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={settings.mayaNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, mayaNumber: e.target.value })
                  }
                  placeholder="Leave blank if not active yet"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-sm text-[#e5b454] outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Bank Name <span className="font-normal text-slate-500">(Optional — e.g., BPI / BDO)</span>
                </label>
                <input
                  type="text"
                  value={settings.bankName}
                  onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                  placeholder="Leave blank if not active yet"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Bank Account Name <span className="font-normal text-slate-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={settings.bankAccountName}
                  onChange={(e) =>
                    setSettings({ ...settings, bankAccountName: e.target.value })
                  }
                  placeholder="Leave blank if not active yet"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Bank Account Number <span className="font-normal text-slate-500">(Optional — leave blank to hide Bank option)</span>
                </label>
                <input
                  type="text"
                  value={settings.bankAccountNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, bankAccountNumber: e.target.value })
                  }
                  placeholder="Leave blank if not active yet"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-sm text-[#e5b454] outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Checkout Payment Instructions
                </label>
                <textarea
                  rows={3}
                  value={settings.paymentInstructions}
                  onChange={(e) =>
                    setSettings({ ...settings, paymentInstructions: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-6 py-3 text-xs font-extrabold text-[#090b10]"
            >
              {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Platform Payment Accounts
            </button>
          </form>
        )}

        {/* TAB 4: REVENUE & PLAN MIX + EDITABLE PLAN PRICING */}
        {tab === "revenue" && (() => {
          const livePlans = buildPlans(settings);
          return (
          <div className="space-y-6">
            {/* Editable Plan Pricing Panel */}
            <form
              onSubmit={handleSavePricing}
              className="rounded-3xl border border-[#e5b454]/30 bg-[#141821] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-white">
                    <Crown className="h-4 w-4 text-[#e5b454]" />
                    Subscription Plan Pricing (Editable by Super Admin)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Edit your plan amounts anytime — changes automatically update the Homepage,
                    Church Plan &amp; Upgrade screen, and GCash/Bank Checkout totals.
                  </p>
                </div>
                <span className="rounded-full bg-[#e5b454]/15 px-3 py-1 text-[10px] font-extrabold text-[#e5b454]">
                  LIVE ACROSS APP
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#0b0e15] p-4 space-y-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-400">
                    Basic Free Trial (Months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={settings.basicFreeMonths}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        basicFreeMonths: Number(e.target.value) || 1,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#141821] px-3 py-2 font-mono text-base font-extrabold text-white outline-none focus:border-[#e5b454]"
                  />
                  <p className="text-[11px] text-slate-400">
                    ₱0 free for {livePlans.BASIC.badge}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#e5b454]/30 bg-[#0b0e15] p-4 space-y-2">
                  <label className="block text-[11px] font-bold uppercase text-[#e5b454]">
                    Advance Monthly (₱)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    required
                    value={settings.advanceMonthlyPrice}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        advanceMonthlyPrice: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#141821] px-3 py-2 font-mono text-base font-extrabold text-[#e5b454] outline-none focus:border-[#e5b454]"
                  />
                  <p className="text-[11px] text-emerald-400">
                    Yearly: ₱{livePlans.ADVANCE.yearlyTotal.toLocaleString()}/yr (₱
                    {livePlans.ADVANCE.yearlyMonthlyEquivalent.toLocaleString()}/mo)
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-500/30 bg-[#0b0e15] p-4 space-y-2">
                  <label className="block text-[11px] font-bold uppercase text-emerald-400">
                    Pro Monthly (₱)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    required
                    value={settings.proMonthlyPrice}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        proMonthlyPrice: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#141821] px-3 py-2 font-mono text-base font-extrabold text-emerald-400 outline-none focus:border-[#e5b454]"
                  />
                  <p className="text-[11px] text-emerald-400">
                    Yearly: ₱{livePlans.PRO.yearlyTotal.toLocaleString()}/yr (₱
                    {livePlans.PRO.yearlyMonthlyEquivalent.toLocaleString()}/mo)
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0b0e15] p-4 space-y-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-400">
                    Yearly Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    required
                    value={settings.yearlyDiscountPercent}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        yearlyDiscountPercent: Math.min(
                          80,
                          Math.max(0, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#141821] px-3 py-2 font-mono text-base font-extrabold text-white outline-none focus:border-[#e5b454]"
                  />
                  <p className="text-[11px] text-slate-400">
                    Auto-calculates Yearly total &amp; savings
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPricing}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-6 py-2.5 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
              >
                {savingPricing && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Plan Pricing
              </button>
            </form>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-4">
                <h2 className="text-base font-bold text-white">Plan Distribution</h2>
                {[
                  {
                    label: `Basic (₱0 • ${settings.basicFreeMonths} mo Free)`,
                    count: basicCount,
                    color: "#94a3b8",
                  },
                  {
                    label: `Advance (₱${livePlans.ADVANCE.monthlyPrice.toLocaleString()}/mo • ₱${livePlans.ADVANCE.yearlyTotal.toLocaleString()}/yr)`,
                    count: advanceCount,
                    color: "#e5b454",
                  },
                  {
                    label: `Pro (₱${livePlans.PRO.monthlyPrice.toLocaleString()}/mo • ₱${livePlans.PRO.yearlyTotal.toLocaleString()}/yr)`,
                    count: proCount,
                    color: "#10b981",
                  },
                ].map((row) => {
                  const pct =
                    churches.length > 0
                      ? Math.round((row.count / churches.length) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex justify-between gap-2 text-xs font-bold">
                        <span className="text-slate-200">{row.label}</span>
                        <span className="shrink-0 text-slate-400">
                          {row.count} church{row.count === 1 ? "" : "es"} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b0e15]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: row.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-3">
                <h2 className="text-base font-bold text-white">
                  Approved Subscription Payments
                </h2>
                {subs.filter((s) => s.status === "ACTIVE" || s.status === "SUPERSEDED")
                  .length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No approved subscription payments yet.
                  </p>
                ) : (
                  subs
                    .filter(
                      (s) =>
                        (s.status === "ACTIVE" || s.status === "SUPERSEDED") &&
                        s.amount > 0
                    )
                    .map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0b0e15] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-bold text-white">{s.churchName}</p>
                          <p className="text-[11px] text-slate-400">
                            {s.planTier} ({s.billingCycle}
                            {s.discountPercent > 0 ? ` -${s.discountPercent}%` : ""}) •{" "}
                            {s.paymentMethod}
                          </p>
                        </div>
                        <span className="font-mono font-extrabold text-emerald-400">
                          {formatCurrency(s.amount)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
          );
        })()}

        {/* TAB 5: PLATFORM SECURITY & EMAIL / OTP */}
        {tab === "security" && (
          <div className="mx-auto max-w-2xl space-y-5">
            {/* System Email & OTP Card */}
            <div className="rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-white">
                    <Mail className="h-4 w-4 text-[#e5b454]" />
                    System Email &amp; 6-Digit OTP ({mailerStatus.configured ? mailerStatus.provider : "Direct Gmail"})
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Powers Forgot Password OTP codes and automatic email alerts to{" "}
                    <strong className="text-white">{adminProfile.email}</strong> for new churches,
                    upgrade payments, and custom feature requests.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase ${
                    mailerStatus.configured
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  {mailerStatus.configured ? `${mailerStatus.provider} Connected` : "Needs Gmail Webhook"}
                </span>
              </div>

              <div className="grid gap-2 rounded-2xl border border-white/10 bg-[#0b0e15] p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500">
                    Active Provider
                  </span>
                  <p className="font-mono text-slate-200">
                    {mailerStatus.configured ? mailerStatus.provider : "Not connected yet"}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500">
                    Super Admin Alert Inbox
                  </span>
                  <p className="font-mono text-[#e5b454]">{adminProfile.email}</p>
                </div>
              </div>

              {!mailerStatus.configured && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200/90 space-y-1.5">
                  <p className="font-bold text-amber-300">
                    How to activate Direct Gmail &amp; OTP (2 minutes, 100% Free, No SMS needed):
                  </p>
                  <p>
                    1. Open <strong>script.google.com</strong> signed in as <code className="rounded bg-black/30 px-1">{adminProfile.email}</code>, paste the ChurchOne Gmail Mailer script, and click <strong>Deploy → New deployment → Web app</strong> (Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong>).
                  </p>
                  <p>
                    2. In Cloudflare Dashboard → <strong>Workers &amp; Pages → church-one → Settings → Variables and Secrets</strong>, add Secrets{" "}
                    <code className="rounded bg-black/30 px-1 font-bold text-white">GMAIL_WEBHOOK_URL</code> and{" "}
                    <code className="rounded bg-black/30 px-1 font-bold text-white">GMAIL_WEBHOOK_SECRET</code>.
                  </p>
                  <p>
                    3. Click <strong>Send Test Email</strong> below to verify instant delivery to your Gmail Inbox!
                  </p>
                </div>
              )}

              <button
                type="button"
                disabled={sendingTestEmail}
                onClick={handleSendTestEmail}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-5 py-2.5 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
              >
                {sendingTestEmail ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send Test Email to {adminProfile.email}
              </button>
            </div>

            {/* Phone SMS OTP Gateway Card */}
            <div className="rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-white">
                    <Phone className="h-4 w-4 text-emerald-400" />
                    Phone SMS OTP Gateway ({smsStatus.configured ? smsStatus.provider : "Android Unli-Text"})
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Enables automatic 6-digit SMS verification codes when members sign up or reset passwords using their mobile number (<code className="text-slate-200">09XX-XXX-XXXX</code>).
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase ${
                    smsStatus.configured
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  {smsStatus.configured ? `${smsStatus.provider} Connected` : "Needs Android SMS Credentials"}
                </span>
              </div>

              {!smsStatus.configured && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200/90 space-y-1.5">
                  <p className="font-bold text-amber-300">
                    How to connect Android Unli-Text SMS Gateway (Free / Unli-Text SIM):
                  </p>
                  <p>
                    1. On your spare Android phone (with Unli All-Net Text SIM + Wi-Fi), install <strong>SMS Gateway for Android</strong> from <code className="rounded bg-black/30 px-1 text-white">sms-gate.app</code>.
                  </p>
                  <p>
                    2. Open the app, turn ON <strong>Cloud Server</strong>, and copy the generated <strong>Username</strong> and <strong>Password</strong>.
                  </p>
                  <p>
                    3. In Cloudflare Dashboard → <strong>Workers &amp; Pages → church-one → Settings → Variables and Secrets</strong>, add 2 Secrets:{" "}
                    <code className="rounded bg-black/30 px-1 font-bold text-white">SMSGATE_USERNAME</code> and{" "}
                    <code className="rounded bg-black/30 px-1 font-bold text-white">SMSGATE_PASSWORD</code>.
                  </p>
                  <p className="text-[11px] text-amber-100/80">
                    (Also supports <code>SEMAPHORE_API_KEY</code> or <code>SMS_WEBHOOK_URL</code> if you ever switch to a paid cloud gateway.)
                  </p>
                </div>
              )}

              <form onSubmit={handleSendTestSms} className="flex flex-wrap items-center gap-2">
                <input
                  type="tel"
                  required
                  value={testSmsPhone}
                  onChange={(e) => setTestSmsPhone(e.target.value)}
                  placeholder="0936-730-1620"
                  className="flex-1 min-w-[180px] rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  disabled={sendingTestSms}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-[#090b10] hover:bg-emerald-400 disabled:opacity-60"
                >
                  {sendingTestSms ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send Test SMS
                </button>
              </form>
            </div>

            {/* Update Super Admin Email & Name */}
            <form
              onSubmit={handleUpdateAdminProfile}
              className="rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-4"
            >
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-white">
                  <Users className="h-4 w-4 text-[#e5b454]" />
                  Super Admin Email &amp; Profile
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Update the email address used for Super Admin login and platform notifications.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-300">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-300">
                    Super Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-[#e5b454] outline-none focus:border-[#e5b454]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Confirm Current Password *
                </label>
                <input
                  type="password"
                  required
                  value={profilePw}
                  onChange={(e) => setProfilePw(e.target.value)}
                  placeholder="Enter your current password to save email changes"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/15 px-5 py-2.5 text-xs font-extrabold text-[#e5b454] hover:bg-[#e5b454]/25 disabled:opacity-60"
              >
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Email &amp; Name
              </button>
            </form>

            <ChangePasswordCard
              title="Change Super Admin Password"
              subtitle={`Protects your Platform Super Admin account (${adminProfile.email}) and automatically revokes all other sessions.`}
              usernameEmail={adminProfile.email}
              onPasswordChanged={() => setDefaultPwWarning(false)}
            />

            <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-2.5 text-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Production Launch Security Status
              </h3>
              <p className="text-emerald-300">
                ✓ Public 1-Click Super Admin &amp; Demo logins are disabled in production
              </p>
              <p className="text-emerald-300">
                ✓ Login brute-force rate limiting active (10 attempts / 15 min)
              </p>
              <p className="text-emerald-300">
                ✓ HTTP Security Headers enabled (X-Frame-Options, nosniff, Referrer-Policy)
              </p>
              <p className={defaultPwWarning ? "text-amber-300" : "text-emerald-300"}>
                {defaultPwWarning
                  ? "⚠ Change your default Super Admin password above"
                  : "✓ Custom Super Admin password configured"}
              </p>
            </div>
          </div>
        )}
      </main>

      {/* FREEZE / ARCHIVE MODAL */}
      {statusModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await handleChurchPatch(statusModalTarget.church.id, {
                accountStatus: statusModalTarget.nextStatus,
                statusReason: statusReasonDraft.trim() || null,
              });
              setStatusModalTarget(null);
              setStatusReasonDraft("");
            }}
            className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-[#141821] p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  statusModalTarget.nextStatus === "FROZEN"
                    ? "bg-sky-500/20 text-sky-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {statusModalTarget.nextStatus === "FROZEN" ? (
                  <Snowflake className="h-5 w-5" />
                ) : (
                  <Archive className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {statusModalTarget.nextStatus === "FROZEN"
                    ? "Freeze Church Account?"
                    : "Archive Church Workspace?"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {statusModalTarget.nextStatus === "FROZEN" ? (
                    <>
                      Temporarily freezes <strong className="text-white">{statusModalTarget.church.name}</strong> and hides it from the public directory. All data stays 100% safe and you can <strong>Unfreeze</strong> anytime.
                    </>
                  ) : (
                    <>
                      Moves <strong className="text-white">{statusModalTarget.church.name}</strong> to Archived status without deleting any records. Pastors can still download backups and you can <strong>Restore</strong> anytime.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                Optional Note / Reason (shown to church leadership)
              </label>
              <input
                type="text"
                value={statusReasonDraft}
                onChange={(e) => setStatusReasonDraft(e.target.value)}
                placeholder={
                  statusModalTarget.nextStatus === "FROZEN"
                    ? "e.g., Temporary hold pending payment verification"
                    : "e.g., Archived per Pastor request — records preserved"
                }
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setStatusModalTarget(null);
                  setStatusReasonDraft("");
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === statusModalTarget.church.id}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-[#090b10] disabled:opacity-50 ${
                  statusModalTarget.nextStatus === "FROZEN"
                    ? "bg-sky-400 hover:bg-sky-300"
                    : "bg-amber-400 hover:bg-amber-300"
                }`}
              >
                {busyId === statusModalTarget.church.id && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                {statusModalTarget.nextStatus === "FROZEN"
                  ? "Confirm Freeze"
                  : "Confirm Archive"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESTRICT / BLOCK USER MODAL */}
      {userModModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await handleUpdateUserStatus(
                userModModal.user,
                userModModal.nextStatus,
                userModReason.trim() || null
              );
              setUserModModal(null);
              setUserModReason("");
            }}
            className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-[#141821] p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  userModModal.nextStatus === "BLOCKED"
                    ? "bg-rose-500/20 text-rose-400"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {userModModal.nextStatus === "BLOCKED" ? (
                  <Ban className="h-5 w-5" />
                ) : (
                  <AlertTriangle className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {userModModal.nextStatus === "BLOCKED"
                    ? "Block User Account?"
                    : "Restrict User Account?"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {userModModal.nextStatus === "BLOCKED" ? (
                    <>
                      Immediately signs out and blocks{" "}
                      <strong className="text-white">{userModModal.user.fullName}</strong>{" "}
                      from signing into ChurchOne until you click Activate.
                    </>
                  ) : (
                    <>
                      Limits{" "}
                      <strong className="text-white">{userModModal.user.fullName}</strong>{" "}
                      to read-only access (cannot publish posts, comments, or create churches).
                    </>
                  )}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                Optional Reason (shown to user)
              </label>
              <input
                type="text"
                value={userModReason}
                onChange={(e) => setUserModReason(e.target.value)}
                placeholder={
                  userModModal.nextStatus === "BLOCKED"
                    ? "e.g., Violated church community guidelines"
                    : "e.g., Temporary posting restriction"
                }
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setUserModModal(null);
                  setUserModReason("");
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyUserId === userModModal.user.id}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50 ${
                  userModModal.nextStatus === "BLOCKED"
                    ? "bg-rose-500 text-white hover:bg-rose-400"
                    : "bg-amber-400 text-[#090b10] hover:bg-amber-300"
                }`}
              >
                {userModModal.nextStatus === "BLOCKED"
                  ? "Confirm Block"
                  : "Confirm Restrict"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE USER CONFIRMATION MODAL */}
      {deleteUserTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/40 bg-[#141821] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Delete User Permanently?
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  This permanently deletes{" "}
                  <strong className="text-white">{deleteUserTarget.fullName}</strong> (
                  {formatDisplayEmail(deleteUserTarget.email) || deleteUserTarget.phone})
                  and removes their memberships, posts, and active sessions.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteUserTarget(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={handleConfirmDeleteUser}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                {deletingUser ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAFE DELETE CHURCH CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmDeleteChurch}
            className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/40 bg-[#141821] p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Delete Church Workspace?
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  This permanently deletes <strong className="text-white">{deleteTarget.name}</strong>{" "}
                  (<code className="text-rose-300">/c/{deleteTarget.slug}</code>) and all its
                  church records ({deleteTarget.memberCount} member
                  {deleteTarget.memberCount === 1 ? "" : "s"}, {deleteTarget.lifeGroupCount} life
                  groups, finances, events, attendance). User login accounts remain intact.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={sendFinalBackupOnDelete}
                onChange={(e) => setSendFinalBackupOnDelete(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong>Email final backup archive</strong> to this church&apos;s Gmail before deleting (recommended so they keep a copy of their records).
              </span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                Type <code className="rounded bg-white/10 px-1.5 py-0.5 text-rose-300">{deleteTarget.slug}</code> to confirm *
              </label>
              <input
                type="text"
                required
                value={deleteConfirmSlug}
                onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                placeholder={deleteTarget.slug}
                className="w-full rounded-xl border border-rose-500/30 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-rose-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingChurch}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmSlug("");
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  deletingChurch ||
                  deleteConfirmSlug.trim().toLowerCase() !==
                    deleteTarget.slug.toLowerCase()
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-40"
              >
                {deletingChurch ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Permanently Delete
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

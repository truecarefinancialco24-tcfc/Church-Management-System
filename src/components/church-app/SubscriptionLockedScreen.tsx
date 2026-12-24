"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Crown,
  Lock,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { SubscriptionLifecycleInfo } from "@/lib/plans";
import { ChurchEmblem } from "../ChurchEmblem";
import { BillingView } from "./BillingView";
import {
  ChurchInfo,
  PlatformPaymentSettings,
  SubscriptionRecordItem,
} from "./types";

interface SubscriptionLockedScreenProps {
  church: ChurchInfo;
  lifecycle: SubscriptionLifecycleInfo;
  user: { id: string; fullName: string; email: string } | null;
  canManageChurch: boolean;
  isPlatformAdmin: boolean;
  usage: {
    members: number;
    lifeGroups: number;
    givingChannels: number;
  };
  history: SubscriptionRecordItem[];
  platformSettings: PlatformPaymentSettings;
  onPlanUpdated: (updated: {
    mode: "ACTIVATED" | "PENDING_APPROVAL";
    planTier: string;
    billingCycle: string;
    planExpiresAt: string | null;
    isVerified: boolean;
    record: SubscriptionRecordItem;
  }) => void;
}

export function SubscriptionLockedScreen({
  church,
  lifecycle,
  user,
  canManageChurch,
  isPlatformAdmin,
  usage,
  history,
  platformSettings,
  onPlanUpdated,
}: SubscriptionLockedScreenProps) {
  const pendingRenewal = history.find((h) => h.status === "PENDING");

  return (
    <div className="min-h-screen bg-[#090b10] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-300 hover:border-[#e5b454]/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#e5b454]" />
            Back to ChurchOne Hub
          </Link>

          {isPlatformAdmin && (
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Crown className="h-3.5 w-3.5" />
              Unlock in Super Admin
            </Link>
          )}
        </div>

        {/* Locked Status Hero Card */}
        <div className="rounded-3xl border border-rose-500/40 bg-gradient-to-b from-[#231016] to-[#141821] p-6 text-center space-y-4">
          <div className="mx-auto flex items-center justify-center gap-3">
            <ChurchEmblem
              color={church.primaryColor}
              logoUrl={church.logoUrl}
              alt={church.name}
              size={52}
            />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
            <Lock className="h-3.5 w-3.5" />
            Subscription Expired — Workspace Paused
          </div>

          <h1 className="text-xl font-extrabold text-white sm:text-2xl">
            {church.name}
          </h1>

          <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-300">
            {canManageChurch ? (
              <>
                Your <strong>{church.planTier}</strong> subscription expired on{" "}
                <strong className="text-rose-300">
                  {lifecycle.expiresAtIso ? formatDate(lifecycle.expiresAtIso) : "recently"}
                </strong>{" "}
                and the 3-day grace period has ended. Renew below via GCash, Maya, or Bank
                Transfer to unlock full church access immediately upon approval.
              </>
            ) : (
              <>
                This church app is temporarily paused pending subscription renewal. Please
                contact your <strong>Senior Pastor</strong> or{" "}
                <strong>Church Administrator</strong>.
              </>
            )}
          </p>

          <div className="mx-auto inline-flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-[11px] font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              100% of your church members, giving records &amp; data are completely safe.
            </span>
          </div>

          {!user && (
            <div className="pt-2">
              <Link
                href={`/auth?next=/c/${church.slug}`}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-5 py-2.5 text-xs font-extrabold text-[#090b10]"
              >
                <LogIn className="h-4 w-4" />
                Pastor / Admin Sign In to Renew
              </Link>
            </div>
          )}
        </div>

        {/* Pending Renewal Notice */}
        {canManageChurch && pendingRenewal && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/15 p-4 text-xs text-amber-200">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="font-extrabold text-amber-100">
                Renewal Payment Submitted &amp; Pending Approval
              </p>
              <p className="mt-0.5 text-amber-200/85">
                We received your <strong>{pendingRenewal.planTier}</strong> (
                {pendingRenewal.billingCycle}) payment via{" "}
                <strong>{pendingRenewal.paymentMethod}</strong>
                {pendingRenewal.referenceNo ? ` (Ref: ${pendingRenewal.referenceNo})` : ""}.
                Your church app will unlock automatically as soon as the Platform Admin approves
                it!
              </p>
            </div>
          </div>
        )}

        {/* Pastor/Admin Renewal Checkout */}
        {canManageChurch && (
          <BillingView
            church={church}
            canManageChurch={true}
            usage={usage}
            history={history}
            platformSettings={platformSettings}
            onNavigate={() => {}}
            onPlanUpdated={onPlanUpdated}
          />
        )}
      </div>
    </div>
  );
}

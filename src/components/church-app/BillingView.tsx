"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Loader2,
  Receipt,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  Zap,
} from "lucide-react";
import {
  BillingCycle,
  buildPlans,
  computePlanPrice,
  getBasicTrialDaysLeft,
  normalizePlanPricing,
  normalizePlanTier,
  PLAN_ORDER,
  PlanTier,
} from "@/lib/plans";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  AppScreen,
  ChurchInfo,
  PlatformPaymentSettings,
  SubscriptionRecordItem,
} from "./types";

interface BillingViewProps {
  church: ChurchInfo;
  canManageChurch: boolean;
  usage: {
    members: number;
    lifeGroups: number;
    givingChannels: number;
  };
  history: SubscriptionRecordItem[];
  platformSettings: PlatformPaymentSettings;
  onPlanUpdated: (updated: {
    mode: "ACTIVATED" | "PENDING_APPROVAL";
    planTier: PlanTier;
    billingCycle: BillingCycle;
    planExpiresAt: string | null;
    isVerified: boolean;
    record: SubscriptionRecordItem;
  }) => void;
  onNavigate?: (screen: AppScreen) => void;
}

export function BillingView({
  church,
  canManageChurch,
  usage,
  history,
  platformSettings,
  onPlanUpdated,
  onNavigate,
}: BillingViewProps) {
  const pricingCfg = normalizePlanPricing(platformSettings);
  const livePlans = buildPlans(pricingCfg);
  const currentTier = normalizePlanTier(church.planTier);
  const currentCycle: BillingCycle =
    church.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY";
  const currentPlan = livePlans[currentTier];
  const basicTrialDaysLeft = getBasicTrialDaysLeft(currentTier, church.planExpiresAt);

  const availableMethods: Array<"GCASH" | "MAYA" | "BANK"> = [
    ...(platformSettings.gcashNumber.trim() ? (["GCASH"] as const) : []),
    ...(platformSettings.mayaNumber.trim() ? (["MAYA"] as const) : []),
    ...(platformSettings.bankAccountNumber.trim() ? (["BANK"] as const) : []),
  ];
  const activeMethods: Array<"GCASH" | "MAYA" | "BANK"> =
    availableMethods.length > 0 ? availableMethods : ["GCASH"];

  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("YEARLY");
  const [checkoutTier, setCheckoutTier] = useState<Exclude<PlanTier, "BASIC"> | null>(
    null
  );
  const [paymentMethod, setPaymentMethod] = useState<"GCASH" | "MAYA" | "BANK">(
    activeMethods[0]
  );
  const [referenceNo, setReferenceNo] = useState("");
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingRequest = history.find((h) => h.status === "PENDING");

  function copyNumber(val: string, key: string) {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  function handleProofUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250 * 1024) {
      setError("Receipt image should be under 250 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setProofUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSwitchBasic() {
    if (!canManageChurch) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/subscription`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planTier: "BASIC", billingCycle: "MONTHLY" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not switch plan.");
      } else {
        onPlanUpdated({
          mode: "ACTIVATED",
          planTier: "BASIC",
          billingCycle: "MONTHLY",
          planExpiresAt: null,
          isVerified: data.church.isVerified,
          record: {
            id: data.record.id,
            planTier: data.record.planTier,
            billingCycle: data.record.billingCycle,
            amount: data.record.amount,
            discountPercent: data.record.discountPercent,
            status: data.record.status,
            paymentMethod: data.record.paymentMethod,
            referenceNo: data.record.referenceNo,
            proofUrl: data.record.proofUrl,
            reviewNote: data.record.reviewNote,
            createdAt: data.record.createdAt,
            expiresAt: data.record.expiresAt,
          },
        });
        setNotice("Switched church workspace to Basic (Free).");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutTier || !canManageChurch) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch(`/api/churches/${church.slug}/subscription`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planTier: checkoutTier,
          billingCycle: selectedCycle,
          paymentMethod,
          referenceNo,
          proofUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit upgrade payment.");
      } else {
        onPlanUpdated({
          mode: "PENDING_APPROVAL",
          planTier: normalizePlanTier(data.church.planTier),
          billingCycle: data.church.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY",
          planExpiresAt: data.church.planExpiresAt,
          isVerified: data.church.isVerified,
          record: {
            id: data.record.id,
            planTier: data.record.planTier,
            billingCycle: data.record.billingCycle,
            amount: data.record.amount,
            discountPercent: data.record.discountPercent,
            status: data.record.status,
            paymentMethod: data.record.paymentMethod,
            referenceNo: data.record.referenceNo,
            proofUrl: data.record.proofUrl,
            reviewNote: data.record.reviewNote,
            createdAt: data.record.createdAt,
            expiresAt: data.record.expiresAt,
          },
        });
        setCheckoutTier(null);
        setReferenceNo("");
        setProofUrl(null);
        setNotice(
          `Upgrade payment submitted! Your ${livePlans[checkoutTier].name} (${selectedCycle}) plan will activate as soon as the Platform Admin verifies Ref: ${data.record.referenceNo}.`
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const checkoutPricing = checkoutTier
    ? computePlanPrice(checkoutTier, selectedCycle, pricingCfg)
    : null;
  const checkoutPlan = checkoutTier ? livePlans[checkoutTier] : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {onNavigate && (
            <button
              onClick={() => onNavigate("more")}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4 text-[#e5b454]" />
            </button>
          )}
          <h2 className="text-xl font-extrabold text-white">Plan &amp; Upgrade</h2>
        </div>
        <span className="rounded-full bg-[#e5b454]/15 px-3 py-1 text-xs font-extrabold text-[#e5b454]">
          {currentPlan.name.toUpperCase()}
          {currentTier !== "BASIC" ? ` • ${currentCycle}` : " • FREE"}
        </span>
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

      {/* Pending Upgrade Banner */}
      {pendingRequest && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#e5b454]" />
            <div className="text-xs">
              <p className="font-extrabold text-[#f3ca74]">
                Upgrade Payment Pending Verification
              </p>
              <p className="mt-0.5 text-slate-300">
                Requested <strong>{pendingRequest.planTier}</strong> ({pendingRequest.billingCycle}
                {pendingRequest.discountPercent > 0
                  ? ` — ${pendingRequest.discountPercent}% OFF`
                  : ""}
                ) for <strong>{formatCurrency(pendingRequest.amount)}</strong> via{" "}
                <strong>{pendingRequest.paymentMethod}</strong> (Ref:{" "}
                <code className="font-mono text-[#e5b454]">{pendingRequest.referenceNo}</code>).
                Once approved by the Platform Admin, your features unlock automatically.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Current Plan & Usage Meters */}
      <div className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Current Subscription for {church.name}
            </p>
            <h3 className="mt-0.5 text-lg font-extrabold text-white">
              {currentPlan.name} Plan{" "}
              <span className="text-sm font-semibold text-[#e5b454]">
                ({currentTier === "BASIC"
                  ? basicTrialDaysLeft !== null
                    ? `${pricingCfg.basicFreeMonths}-Month Free Trial • ${basicTrialDaysLeft} days left`
                    : `${pricingCfg.basicFreeMonths} Months Free`
                  : currentCycle === "YEARLY"
                    ? `Yearly — ${pricingCfg.yearlyDiscountPercent}% OFF`
                    : "Monthly"})
              </span>
            </h3>
          </div>
          {church.planExpiresAt && (
            <span className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-1.5 text-[11px] text-slate-300">
              {currentTier === "BASIC" ? "Free Trial Ends: " : "Renews: "}
              <strong>{formatDate(church.planExpiresAt)}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: "Members", used: usage.members, limit: currentPlan.limits.maxMembers },
            {
              label: "Life Groups",
              used: usage.lifeGroups,
              limit: currentPlan.limits.maxLifeGroups,
            },
            {
              label: "Direct Accounts",
              used: usage.givingChannels,
              limit: currentPlan.limits.maxGivingChannels,
            },
          ].map((u) => {
            const pct = u.limit ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 100;
            return (
              <div
                key={u.label}
                className="rounded-2xl border border-white/5 bg-[#0b0e15] p-3"
              >
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  {u.label}
                </p>
                <p className="mt-1 text-sm font-extrabold text-white">
                  {u.used}
                  <span className="text-xs font-normal text-slate-500">
                    {" "}
                    / {u.limit === null ? "∞" : u.limit}
                  </span>
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full ${
                      u.limit && pct >= 90 ? "bg-rose-500" : "bg-[#e5b454]"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Billing Cycle Toggle */}
      <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#e5b454]/25 bg-[#141821] p-4 sm:flex-row">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Sparkles className="h-4 w-4 text-[#e5b454]" />
            Save {pricingCfg.yearlyDiscountPercent}% with Yearly Billing
          </p>
          <p className="text-xs text-slate-400">
            Pay via GCash, Maya, or Bank Transfer and activate Advance or Pro.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0b0e15] p-1">
          <button
            type="button"
            onClick={() => setSelectedCycle("MONTHLY")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
              selectedCycle === "MONTHLY"
                ? "bg-white text-[#090b10]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setSelectedCycle("YEARLY")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
              selectedCycle === "YEARLY"
                ? "bg-[#e5b454] text-[#090b10]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <span>Yearly</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                selectedCycle === "YEARLY"
                  ? "bg-[#090b10] text-[#e5b454]"
                  : "bg-emerald-500/20 text-emerald-300"
              }`}
            >
              -{pricingCfg.yearlyDiscountPercent}%
            </span>
          </button>
        </div>
      </div>

      {/* 3 Plan Cards */}
      <div className="space-y-3.5">
        {PLAN_ORDER.map((tierKey) => {
          const plan = livePlans[tierKey];
          const isCurrent =
            currentTier === tierKey &&
            (tierKey === "BASIC" || currentCycle === selectedCycle);
          const isAdvance = tierKey === "ADVANCE";
          const isPro = tierKey === "PRO";
          const isFree = tierKey === "BASIC";
          const displayMonthly =
            selectedCycle === "YEARLY" ? plan.yearlyMonthlyEquivalent : plan.monthlyPrice;

          return (
            <div
              key={tierKey}
              className={`rounded-3xl border p-5 transition ${
                isCurrent
                  ? "border-emerald-500/60 bg-emerald-500/5"
                  : isAdvance
                    ? "border-[#e5b454]/60 bg-[#171510]"
                    : "border-white/10 bg-[#141821]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-extrabold text-white">{plan.name}</h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        isAdvance
                          ? "bg-[#e5b454] text-[#090b10]"
                          : isPro
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {isPro && <Crown className="h-3 w-3" />}
                      {isAdvance && <Zap className="h-3 w-3" />}
                      {plan.badge}
                    </span>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-[#090b10]">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{plan.tagline}</p>
                </div>

                <div className="text-right">
                  {isFree ? (
                    <div>
                      <p className="text-2xl font-extrabold text-white">₱0</p>
                      <p className="text-[10px] font-bold text-amber-300">
                        {pricingCfg.basicFreeMonths} Months Free
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-baseline justify-end gap-1.5">
                        {selectedCycle === "YEARLY" && (
                          <span className="text-xs text-slate-500 line-through">
                            ₱{plan.monthlyPrice.toLocaleString()}
                          </span>
                        )}
                        <span className="text-2xl font-extrabold text-white">
                          ₱{displayMonthly.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-slate-400">/mo</span>
                      </div>
                      {selectedCycle === "YEARLY" && (
                        <p className="text-[11px] font-bold text-emerald-400">
                          ₱{plan.yearlyTotal.toLocaleString()}/yr (Save ₱
                          {plan.yearlySavings.toLocaleString()})
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>

              <ul className="mt-4 grid gap-1.5 border-t border-white/10 pt-3.5 text-xs text-slate-300 sm:grid-cols-2">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e5b454]" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4">
                {isCurrent ? (
                  <button
                    disabled
                    className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2.5 text-xs font-extrabold text-emerald-300"
                  >
                    Current Active Plan
                  </button>
                ) : !canManageChurch ? (
                  <p className="text-center text-[11px] text-slate-400">
                    Only the Senior Pastor / Owner or Church Admin can upgrade plans.
                  </p>
                ) : isFree ? (
                  <button
                    disabled={submitting}
                    onClick={handleSwitchBasic}
                    className="w-full rounded-xl border border-white/15 bg-[#0b0e15] py-2.5 text-xs font-extrabold text-slate-200 hover:bg-white/10"
                  >
                    Switch to Basic (Free)
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setError(null);
                      setCheckoutTier(tierKey);
                    }}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition ${
                      isAdvance
                        ? "bg-gradient-to-r from-[#f0c76e] to-[#d49a35] text-[#090b10]"
                        : "bg-emerald-500 text-[#090b10] hover:bg-emerald-400"
                    }`}
                  >
                    Upgrade to {plan.name} (
                    {selectedCycle === "YEARLY"
                      ? `₱${plan.yearlyTotal.toLocaleString()}/yr — 30% OFF`
                      : `₱${plan.monthlyPrice.toLocaleString()}/mo`}
                    )
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Billing History */}
      {history.length > 0 && (
        <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Receipt className="h-4 w-4 text-[#e5b454]" />
            Subscription Billing History
          </h3>
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#0b0e15] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {item.planTier} ({item.billingCycle})
                    {item.discountPercent > 0 && (
                      <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                        {item.discountPercent}% OFF
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {formatDate(item.createdAt)} • {item.paymentMethod}
                    {item.referenceNo ? ` • Ref: ${item.referenceNo}` : ""}
                  </p>
                  {item.reviewNote && (
                    <p className="text-[11px] italic text-slate-400">
                      Note: {item.reviewNote}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-mono font-extrabold text-[#e5b454]">
                    {formatCurrency(item.amount)}
                  </p>
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      item.status === "ACTIVE"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : item.status === "PENDING"
                          ? "bg-amber-500/20 text-[#e5b454]"
                          : item.status === "REJECTED"
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REAL SUBSCRIPTION CHECKOUT MODAL (GCash / Maya / Bank -> Super Admin Approval) */}
      {checkoutTier && checkoutPlan && checkoutPricing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#e5b454]/40 bg-[#121620] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#e5b454]">
                  {platformSettings.platformName} Subscription Checkout
                </p>
                <h3 className="text-lg font-extrabold text-white">
                  Upgrade to {checkoutPlan.name} ({selectedCycle})
                </h3>
              </div>
              <button
                onClick={() => setCheckoutTier(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Price Breakdown Box */}
            <div className="mb-4 rounded-2xl border border-white/10 bg-[#0b0e15] p-4 text-xs space-y-1.5">
              <div className="flex justify-between text-slate-300">
                <span>
                  {checkoutPlan.name} Plan ({selectedCycle})
                </span>
                <span>
                  {selectedCycle === "YEARLY"
                    ? formatCurrency(checkoutPlan.monthlyPrice * 12)
                    : formatCurrency(checkoutPlan.monthlyPrice)}
                </span>
              </div>
              {selectedCycle === "YEARLY" && (
                <div className="flex justify-between font-bold text-emerald-400">
                  <span>Yearly Discount ({pricingCfg.yearlyDiscountPercent}% OFF)</span>
                  <span>-{formatCurrency(checkoutPricing.savings)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-extrabold text-white">
                <span>Total Amount Due</span>
                <span className="text-[#e5b454]">
                  {formatCurrency(checkoutPricing.amount)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector + Platform Receiving Account */}
            <div className="mb-4 space-y-2.5">
              <p className="text-xs font-bold text-slate-300">
                1. Send Payment to Official {platformSettings.platformName} Account:
              </p>
              <div
                className={`grid gap-2 ${
                  activeMethods.length === 1
                    ? "grid-cols-1"
                    : activeMethods.length === 2
                      ? "grid-cols-2"
                      : "grid-cols-3"
                }`}
              >
                {activeMethods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`rounded-xl py-2 text-xs font-extrabold transition ${
                      paymentMethod === m
                        ? "bg-[#e5b454] text-[#090b10]"
                        : "border border-white/10 bg-[#0b0e15] text-slate-300"
                    }`}
                  >
                    {m === "BANK" ? platformSettings.bankName || "Bank Transfer" : m}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                {paymentMethod === "GCASH" && (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-emerald-300">
                        GCash Account
                      </p>
                      <p className="text-xs font-bold text-white">
                        {platformSettings.gcashName}
                      </p>
                      <p className="font-mono text-base font-extrabold text-[#e5b454]">
                        {platformSettings.gcashNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyNumber(platformSettings.gcashNumber, "gcash")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      {copiedKey === "gcash" ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
                {paymentMethod === "MAYA" && (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-emerald-300">
                        Maya Account
                      </p>
                      <p className="text-xs font-bold text-white">
                        {platformSettings.mayaName}
                      </p>
                      <p className="font-mono text-base font-extrabold text-[#e5b454]">
                        {platformSettings.mayaNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyNumber(platformSettings.mayaNumber, "maya")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      {copiedKey === "maya" ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
                {paymentMethod === "BANK" && (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-emerald-300">
                        {platformSettings.bankName} Bank Transfer
                      </p>
                      <p className="text-xs font-bold text-white">
                        {platformSettings.bankAccountName}
                      </p>
                      <p className="font-mono text-base font-extrabold text-[#e5b454]">
                        {platformSettings.bankAccountNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyNumber(platformSettings.bankAccountNumber, "bank")
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0b0e15] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      {copiedKey === "bank" ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {platformSettings.paymentInstructions}
              </p>
            </div>

            {/* Reference & Proof Form */}
            <form onSubmit={handleCheckoutSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  2. Payment Reference Number *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="e.g., GC-884129901"
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-[#e5b454]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  3. Receipt Screenshot (Optional, max 250KB)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-[#0b0e15] px-4 py-3 text-xs font-semibold text-slate-300 hover:bg-white/5">
                  <Upload className="h-4 w-4 text-[#e5b454]" />
                  <span>
                    {proofUrl
                      ? "Receipt screenshot attached ✓ (click to replace)"
                      : "Upload GCash / Maya / Bank receipt photo"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleProofUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] py-3 text-sm font-extrabold text-[#090b10] shadow-lg disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Submit Payment for Verification
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

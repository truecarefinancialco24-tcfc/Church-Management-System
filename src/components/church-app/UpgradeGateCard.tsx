"use client";

import { Crown, Lock, Sparkles } from "lucide-react";
import { PLANS, PlanTier, YEARLY_DISCOUNT_PERCENT } from "@/lib/plans";

interface UpgradeGateCardProps {
  requiredTier: Extract<PlanTier, "ADVANCE" | "PRO">;
  featureTitle: string;
  description: string;
  onUpgradeClick: () => void;
}

export function UpgradeGateCard({
  requiredTier,
  featureTitle,
  description,
  onUpgradeClick,
}: UpgradeGateCardProps) {
  const plan = PLANS[requiredTier];

  return (
    <div className="rounded-3xl border border-[#e5b454]/35 bg-gradient-to-b from-[#1a160e] to-[#121620] p-6 text-center shadow-xl">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e5b454]/15 text-[#e5b454]">
        {requiredTier === "PRO" ? (
          <Crown className="h-7 w-7" />
        ) : (
          <Lock className="h-7 w-7" />
        )}
      </div>

      <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#e5b454]/15 px-3 py-1 text-[11px] font-extrabold text-[#e5b454]">
        <Sparkles className="h-3 w-3" />
        Requires {plan.name} Plan
      </span>

      <h3 className="mt-3 text-xl font-extrabold text-white">{featureTitle}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
        {description}
      </p>

      <div className="mx-auto mt-5 max-w-sm rounded-2xl border border-white/10 bg-[#0b0e15] p-3.5 text-xs">
        <p className="font-bold text-white">
          {plan.name}: ₱{plan.monthlyPrice.toLocaleString()}/month
        </p>
        <p className="mt-0.5 font-semibold text-emerald-400">
          Or ₱{plan.yearlyMonthlyEquivalent.toLocaleString()}/mo billed yearly (Save{" "}
          {YEARLY_DISCOUNT_PERCENT}% — ₱{plan.yearlySavings.toLocaleString()}/yr!)
        </p>
      </div>

      <button
        onClick={onUpgradeClick}
        className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-6 py-3 text-xs font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110"
      >
        Upgrade to {plan.name} Now
      </button>
    </div>
  );
}

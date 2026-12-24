"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Crown, Sparkles, Zap } from "lucide-react";
import {
  BillingCycle,
  buildPlans,
  normalizePlanPricing,
  PLAN_ORDER,
  PlanPricingConfig,
} from "@/lib/plans";

export function PricingSection({
  pricing,
}: {
  pricing?: Partial<PlanPricingConfig>;
}) {
  const [cycle, setCycle] = useState<BillingCycle>("YEARLY");
  const cfg = normalizePlanPricing(pricing);
  const livePlans = buildPlans(cfg);

  return (
    <section
      id="pricing"
      className="border-y border-white/10 bg-[#0c0f17] py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#e5b454]/30 bg-[#e5b454]/10 px-3.5 py-1 text-xs font-bold text-[#f3ca74]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Affordable Ministry Pricing • Built to Help Local Churches</span>
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            {cfg.basicFreeMonths} Months Free on Basic. Only ₱
            {cfg.advanceMonthlyPrice.toLocaleString()}/mo to Grow.
          </h2>
          <p className="mt-2.5 text-sm text-slate-400">
            Designed to be far more affordable than other church platforms. Start with{" "}
            <strong className="text-white">
              {cfg.basicFreeMonths} months free on Basic
            </strong>{" "}
            (limited resources), or upgrade to{" "}
            <strong className="text-[#e5b454]">
              Advance (₱{cfg.advanceMonthlyPrice.toLocaleString()}/mo)
            </strong>{" "}
            and{" "}
            <strong className="text-emerald-400">
              Pro (₱{cfg.proMonthlyPrice.toLocaleString()}/mo)
            </strong>{" "}
            — save{" "}
            <strong className="text-[#e5b454]">{cfg.yearlyDiscountPercent}%</strong> on
            Yearly billing!
          </p>

          {/* Monthly / Yearly (30% OFF) Toggle */}
          <div className="mt-6 inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141821] p-1.5">
            <button
              type="button"
              onClick={() => setCycle("MONTHLY")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                cycle === "MONTHLY"
                  ? "bg-white text-[#090b10]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle("YEARLY")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                cycle === "YEARLY"
                  ? "bg-gradient-to-r from-[#f0c76e] to-[#d49a35] text-[#090b10]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <span>Yearly</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  cycle === "YEARLY"
                    ? "bg-[#090b10] text-[#f0c76e]"
                    : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                SAVE {cfg.yearlyDiscountPercent}%
              </span>
            </button>
          </div>
        </div>

        {/* 3 Tier Cards */}
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {PLAN_ORDER.map((tierKey) => {
            const plan = livePlans[tierKey];
            const isAdvance = tierKey === "ADVANCE";
            const isPro = tierKey === "PRO";
            const isFree = tierKey === "BASIC";
            const displayMonthly =
              cycle === "YEARLY" ? plan.yearlyMonthlyEquivalent : plan.monthlyPrice;

            return (
              <div
                key={tierKey}
                className={`relative flex flex-col rounded-3xl border p-6 transition ${
                  isAdvance
                    ? "border-[#e5b454] bg-gradient-to-b from-[#1a1710] to-[#121620] shadow-xl shadow-[#e5b454]/10"
                    : isPro
                      ? "border-emerald-500/40 bg-[#121620]"
                      : "border-white/10 bg-[#121620]"
                }`}
              >
                <div className="mb-4 flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                      isAdvance
                        ? "bg-[#e5b454] text-[#090b10]"
                        : isPro
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {isPro ? (
                      <Crown className="h-3 w-3" />
                    ) : isAdvance ? (
                      <Zap className="h-3 w-3" />
                    ) : null}
                    {plan.badge}
                  </span>

                  {!isFree && cycle === "YEARLY" && cfg.yearlyDiscountPercent > 0 && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                      {cfg.yearlyDiscountPercent}% OFF
                    </span>
                  )}
                </div>

                <h3 className="text-xl font-extrabold text-white">{plan.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {plan.tagline}
                </p>

                {/* Price Display */}
                <div className="mt-5 border-y border-white/10 py-4">
                  {isFree ? (
                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-extrabold text-white">₱0</span>
                        <span className="text-xs font-semibold text-slate-400">
                          / {cfg.basicFreeMonths} months free
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-amber-300">
                        Limited starter resources • Upgrade anytime
                      </p>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-extrabold text-white">
                          ₱{displayMonthly.toLocaleString()}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          / month
                        </span>
                        {cycle === "YEARLY" && (
                          <span className="text-sm font-semibold text-slate-500 line-through">
                            ₱{plan.monthlyPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                      {cycle === "YEARLY" ? (
                        <p className="mt-1 text-[11px] font-semibold text-emerald-400">
                          Billed ₱{plan.yearlyTotal.toLocaleString()}/year • Save ₱
                          {plan.yearlySavings.toLocaleString()}/yr
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-400">
                          Billed monthly • Switch to Yearly to save ₱
                          {plan.yearlySavings.toLocaleString()}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Highlights */}
                <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-300">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#e5b454]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={`/create-church?plan=${tierKey}&cycle=${cycle}`}
                  className={`mt-6 flex w-full items-center justify-center rounded-xl py-3 text-xs font-extrabold transition ${
                    isAdvance
                      ? "bg-gradient-to-r from-[#f0c76e] to-[#d49a35] text-[#090b10] shadow-md shadow-[#e5b454]/20 hover:brightness-110"
                      : isPro
                        ? "bg-emerald-500 text-[#090b10] hover:bg-emerald-400"
                        : "border border-white/15 bg-[#1a202c] text-white hover:border-[#e5b454]/50"
                  }`}
                >
                  {isFree
                    ? `Start ${cfg.basicFreeMonths} Months Free Basic`
                    : `Choose ${plan.name}`}
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

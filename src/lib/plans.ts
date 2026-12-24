export type PlanTier = "BASIC" | "ADVANCE" | "PRO";
export type BillingCycle = "MONTHLY" | "YEARLY";

export const YEARLY_DISCOUNT_PERCENT = 30;
export const BASIC_FREE_MONTHS = 6;
export const BASIC_FREE_DAYS = 180;
export const RENEWAL_WARNING_DAYS = 7;
export const EXPIRY_GRACE_DAYS = 3;

export interface PlanPricingConfig {
  basicFreeMonths: number;
  advanceMonthlyPrice: number;
  proMonthlyPrice: number;
  yearlyDiscountPercent: number;
}

export const DEFAULT_PLAN_PRICING: PlanPricingConfig = {
  basicFreeMonths: BASIC_FREE_MONTHS,
  advanceMonthlyPrice: 199,
  proMonthlyPrice: 499,
  yearlyDiscountPercent: YEARLY_DISCOUNT_PERCENT,
};

export function normalizePlanPricing(
  pricing?: Partial<PlanPricingConfig> | null
): PlanPricingConfig {
  const basicFreeMonths = Math.max(
    1,
    Math.min(24, Math.round(pricing?.basicFreeMonths ?? DEFAULT_PLAN_PRICING.basicFreeMonths))
  );
  const advanceMonthlyPrice = Math.max(
    0,
    Math.round(pricing?.advanceMonthlyPrice ?? DEFAULT_PLAN_PRICING.advanceMonthlyPrice)
  );
  const proMonthlyPrice = Math.max(
    0,
    Math.round(pricing?.proMonthlyPrice ?? DEFAULT_PLAN_PRICING.proMonthlyPrice)
  );
  const yearlyDiscountPercent = Math.max(
    0,
    Math.min(80, Math.round(pricing?.yearlyDiscountPercent ?? DEFAULT_PLAN_PRICING.yearlyDiscountPercent))
  );
  return {
    basicFreeMonths,
    advanceMonthlyPrice,
    proMonthlyPrice,
    yearlyDiscountPercent,
  };
}

export function buildPlans(
  pricing?: Partial<PlanPricingConfig> | null
): Record<PlanTier, PlanDefinition> {
  const cfg = normalizePlanPricing(pricing);
  const multiplier = (100 - cfg.yearlyDiscountPercent) / 100;

  const advFullYear = cfg.advanceMonthlyPrice * 12;
  const advYearlyTotal = Math.round(advFullYear * multiplier);
  const advYearlyEq = Math.round(advYearlyTotal / 12);
  const advSavings = Math.max(0, advFullYear - advYearlyTotal);

  const proFullYear = cfg.proMonthlyPrice * 12;
  const proYearlyTotal = Math.round(proFullYear * multiplier);
  const proYearlyEq = Math.round(proYearlyTotal / 12);
  const proSavings = Math.max(0, proFullYear - proYearlyTotal);

  return {
    BASIC: {
      ...PLANS.BASIC,
      badge: `${cfg.basicFreeMonths} Months Free`,
      tagline: `Limited starter workspace — free for ${cfg.basicFreeMonths} months so any church can start right away.`,
      highlights: [
        `Free for ${cfg.basicFreeMonths} Months (${cfg.basicFreeMonths * 30}-day starter access)`,
        ...PLANS.BASIC.highlights.slice(1),
      ],
    },
    ADVANCE: {
      ...PLANS.ADVANCE,
      monthlyPrice: cfg.advanceMonthlyPrice,
      yearlyMonthlyEquivalent: advYearlyEq,
      yearlyTotal: advYearlyTotal,
      yearlySavings: advSavings,
    },
    PRO: {
      ...PLANS.PRO,
      monthlyPrice: cfg.proMonthlyPrice,
      yearlyMonthlyEquivalent: proYearlyEq,
      yearlyTotal: proYearlyTotal,
      yearlySavings: proSavings,
    },
  };
}

export type SubscriptionLifecycleState =
  | "ACTIVE"
  | "EXPIRING_SOON"
  | "GRACE_PERIOD"
  | "LOCKED";

export interface SubscriptionLifecycleInfo {
  state: SubscriptionLifecycleState;
  daysRemaining: number | null;
  graceDaysLeft: number;
  isLocked: boolean;
  expiresAtIso: string | null;
  lockDateIso: string | null;
}

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  badge: string;
  tagline: string;
  monthlyPrice: number; // PHP
  yearlyMonthlyEquivalent: number; // PHP/month after 30% off
  yearlyTotal: number; // PHP/year after 30% off
  yearlySavings: number; // PHP saved per year
  limits: {
    maxMembers: number | null; // null = unlimited
    maxLifeGroups: number | null;
    maxGivingChannels: number | null;
    maxGivingFunds: number | null;
  };
  features: {
    attendance: boolean;
    discipleship: boolean;
    expenses: boolean;
    devotionals: boolean;
    reports: boolean;
    auditLog: boolean;
    verifiedBadge: boolean;
    automatedGatewayReady: boolean;
  };
  highlights: string[];
}

export const PLANS: Record<PlanTier, PlanDefinition> = {
  BASIC: {
    tier: "BASIC",
    name: "Basic",
    badge: "6 Months Free",
    tagline: "Limited starter workspace — free for 6 months so any church can start right away.",
    monthlyPrice: 0,
    yearlyMonthlyEquivalent: 0,
    yearlyTotal: 0,
    yearlySavings: 0,
    limits: {
      maxMembers: 30,
      maxLifeGroups: 2,
      maxGivingChannels: 1,
      maxGivingFunds: 2,
    },
    features: {
      attendance: false,
      discipleship: false,
      expenses: false,
      devotionals: false,
      reports: false,
      auditLog: false,
      verifiedBadge: false,
      automatedGatewayReady: false,
    },
    highlights: [
      "Free for 6 Months (180-day starter access)",
      "Limited to 30 church members & 2 Life Groups",
      "1 Direct-to-Church Account & 2 Giving Funds",
      "Church Dashboard, Announcements & Prayer Wall",
      "Events Management & Member RSVP",
      "Digital Member QR ID & Welcome QR Poster",
    ],
  },
  ADVANCE: {
    tier: "ADVANCE",
    name: "Advance",
    badge: "Most Popular",
    tagline: "Affordable all-in-one discipleship, attendance & finance tools for growing churches.",
    monthlyPrice: 199,
    yearlyMonthlyEquivalent: 139, // 199 * 12 = 2,388 -> 30% off = 1,672 (~139/mo)
    yearlyTotal: 1672,
    yearlySavings: 716,
    limits: {
      maxMembers: 300,
      maxLifeGroups: null,
      maxGivingChannels: null,
      maxGivingFunds: null,
    },
    features: {
      attendance: true,
      discipleship: true,
      expenses: true,
      devotionals: true,
      reports: false,
      auditLog: false,
      verifiedBadge: false,
      automatedGatewayReady: false,
    },
    highlights: [
      "Up to 300 church members & Unlimited Life Groups",
      "Everything in Basic, plus:",
      "Live Attendance Tracking + Camera QR Scanner",
      "5-Stage Discipleship Journey Tracking",
      "Unlimited Direct Giving Accounts, Funds & Verify Queue",
      "Expenses Tracking, Bible Devotionals & CSV Exports",
    ],
  },
  PRO: {
    tier: "PRO",
    name: "Pro",
    badge: "All-in-One Unlimited",
    tagline: "Unlimited scale, analytics, verified badge & audit security — still built to help churches.",
    monthlyPrice: 499,
    yearlyMonthlyEquivalent: 349, // 499 * 12 = 5,988 -> 30% off = 4,192 (~349/mo)
    yearlyTotal: 4192,
    yearlySavings: 1796,
    limits: {
      maxMembers: null,
      maxLifeGroups: null,
      maxGivingChannels: null,
      maxGivingFunds: null,
    },
    features: {
      attendance: true,
      discipleship: true,
      expenses: true,
      devotionals: true,
      reports: true,
      auditLog: true,
      verifiedBadge: true,
      automatedGatewayReady: true,
    },
    highlights: [
      "Unlimited Members, Life Groups & Direct Accounts",
      "Everything in Advance, plus:",
      "Reports & Analytics (Trend Line, Status Donut, Funnel)",
      "Verified Church Badge & Full Custom Branding",
      "Security Audit Log & Multi-Treasurer Controls",
      "Print / PDF Reports & Priority Support",
    ],
  },
};

export const PLAN_ORDER: PlanTier[] = ["BASIC", "ADVANCE", "PRO"];

export function normalizePlanTier(tier?: string | null): PlanTier {
  const upper = (tier || "BASIC").toUpperCase();
  if (upper === "PRO") return "PRO";
  if (upper === "ADVANCE" || upper === "ADVANCED") return "ADVANCE";
  return "BASIC";
}

export function getPlan(tier?: string | null): PlanDefinition {
  return PLANS[normalizePlanTier(tier)];
}

export function getBasicTrialDaysLeft(
  planTier?: string | null,
  planExpiresAt?: Date | string | null
): number | null {
  if (normalizePlanTier(planTier) !== "BASIC" || !planExpiresAt) return null;
  const exp = typeof planExpiresAt === "string" ? new Date(planExpiresAt) : planExpiresAt;
  const diffMs = exp.getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 86400000));
}

export function getSubscriptionLifecycle(
  planExpiresAt?: Date | string | null
): SubscriptionLifecycleInfo {
  if (!planExpiresAt) {
    return {
      state: "ACTIVE",
      daysRemaining: null,
      graceDaysLeft: 0,
      isLocked: false,
      expiresAtIso: null,
      lockDateIso: null,
    };
  }

  const exp = typeof planExpiresAt === "string" ? new Date(planExpiresAt) : planExpiresAt;
  const expMs = exp.getTime();
  if (Number.isNaN(expMs)) {
    return {
      state: "ACTIVE",
      daysRemaining: null,
      graceDaysLeft: 0,
      isLocked: false,
      expiresAtIso: null,
      lockDateIso: null,
    };
  }

  const nowMs = Date.now();
  const lockDate = new Date(expMs + EXPIRY_GRACE_DAYS * 86400000);
  const diffMs = expMs - nowMs;

  if (diffMs > RENEWAL_WARNING_DAYS * 86400000) {
    return {
      state: "ACTIVE",
      daysRemaining: Math.ceil(diffMs / 86400000),
      graceDaysLeft: 0,
      isLocked: false,
      expiresAtIso: exp.toISOString(),
      lockDateIso: lockDate.toISOString(),
    };
  }

  if (diffMs > 0) {
    return {
      state: "EXPIRING_SOON",
      daysRemaining: Math.ceil(diffMs / 86400000),
      graceDaysLeft: 0,
      isLocked: false,
      expiresAtIso: exp.toISOString(),
      lockDateIso: lockDate.toISOString(),
    };
  }

  const graceMsLeft = lockDate.getTime() - nowMs;
  if (graceMsLeft > 0) {
    return {
      state: "GRACE_PERIOD",
      daysRemaining: 0,
      graceDaysLeft: Math.ceil(graceMsLeft / 86400000),
      isLocked: false,
      expiresAtIso: exp.toISOString(),
      lockDateIso: lockDate.toISOString(),
    };
  }

  return {
    state: "LOCKED",
    daysRemaining: 0,
    graceDaysLeft: 0,
    isLocked: true,
    expiresAtIso: exp.toISOString(),
    lockDateIso: lockDate.toISOString(),
  };
}

export type RenewalReminderStage = "7D" | "3D" | "1D" | "GRACE" | "LOCKED";

export function getRenewalReminderStage(
  lifecycle: SubscriptionLifecycleInfo
): RenewalReminderStage | null {
  if (lifecycle.state === "LOCKED") return "LOCKED";
  if (lifecycle.state === "GRACE_PERIOD") return "GRACE";
  if (lifecycle.state === "EXPIRING_SOON" && lifecycle.daysRemaining !== null) {
    if (lifecycle.daysRemaining <= 1) return "1D";
    if (lifecycle.daysRemaining <= 3) return "3D";
    return "7D";
  }
  return null;
}

export function computePlanPrice(
  tier: PlanTier,
  cycle: BillingCycle,
  pricing?: Partial<PlanPricingConfig> | null
) {
  const cfg = normalizePlanPricing(pricing);
  const plans = buildPlans(cfg);
  const plan = plans[tier];
  if (tier === "BASIC") {
    return {
      amount: 0,
      discountPercent: 0,
      savings: 0,
      periodLabel: `Free for ${cfg.basicFreeMonths} Months`,
    };
  }
  if (cycle === "YEARLY") {
    return {
      amount: plan.yearlyTotal,
      discountPercent: cfg.yearlyDiscountPercent,
      savings: plan.yearlySavings,
      periodLabel: `per year (₱${plan.yearlyMonthlyEquivalent.toLocaleString()}/mo — Save ${cfg.yearlyDiscountPercent}%)`,
    };
  }
  return {
    amount: plan.monthlyPrice,
    discountPercent: 0,
    savings: 0,
    periodLabel: "per month",
  };
}

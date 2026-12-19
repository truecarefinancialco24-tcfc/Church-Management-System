export function formatCurrency(amount: number, currency = "PHP"): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export const ROLE_LABELS: Record<string, string> = {
  OWNER: "Senior Pastor",
  ADMIN: "Church Admin",
  TREASURER: "Treasurer",
  LEADER: "Leader",
  MEMBER: "Member",
};

export const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  NEW_BELIEVER: "New Believer",
  LEADER: "Leader",
  IN_DISCIPLESHIP: "In Discipleship",
  FIRST_TIMER: "First Timer",
  INACTIVE: "Inactive",
};

export const PROVIDER_LABELS: Record<string, string> = {
  GCASH: "GCash (Direct)",
  MAYA: "Maya (Direct)",
  QRPH: "QR Ph (Direct)",
  BANK: "Bank Transfer (Direct)",
  PAYMONGO: "PayMongo (Automated)",
};

export const DISCIPLESHIP_STAGES = [
  { stage: 1, short: "Discover Life", title: "Discover Life" },
  { stage: 2, short: "Life Group", title: "Life Group Journey" },
  { stage: 3, short: "Encounter", title: "Encounter" },
  { stage: 4, short: "Growth", title: "Growth Journey" },
  { stage: 5, short: "Leadership", title: "Leadership & Multiplication" },
];

export const EXPENSE_CATEGORIES = [
  "UTILITIES",
  "MINISTRY",
  "MISSIONS",
  "FACILITY",
  "EVENTS",
  "OTHERS",
] as const;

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
  TREASURER: "Finance Team",
  LEADER: "Leader",
  MEMBER: "Member",
};

export const STATUS_LABELS: Record<string, string> = {
  PENDING_APPROVAL: "Pending Pastor Approval",
  ACTIVE: "Active",
  NEW_BELIEVER: "New Believer",
  LEADER: "Leader",
  IN_DISCIPLESHIP: "In Discipleship",
  WORKER: "Worker",
  VOLUNTEER: "Volunteer",
  FIRST_TIMER: "First Timer",
  INACTIVE: "Inactive",
};

export const MINISTRY_TITLES = [
  "Senior Pastor",
  "Assistant Pastor",
  "Pastor",
  "Teacher",
  "Prophet",
  "Missionary",
  "Evangelist",
  "Life Group Leader",
  "Youth Leader",
  "Worker",
  "Volunteer",
  "Finance Team",
  "Worship Team",
  "Media Team",
  "Prayer Intercessor",
  "Member",
] as const;

export const AGE_GROUP_LABELS: Record<string, string> = {
  ADULT: "Adult",
  YOUNG_PRO: "Young Professional",
  YOUTH: "Youth",
  KIDS: "Kids",
};

export const LIFE_GROUP_CATEGORIES = [
  { value: "LIFE_GROUP", label: "Life Group / Cell Group" },
  { value: "YOUTH", label: "Youth Group" },
  { value: "YOUNG_PRO", label: "Young Professionals" },
  { value: "KIDS", label: "Kids Ministry" },
  { value: "WOMEN", label: "Women's Ministry" },
  { value: "MEN", label: "Men's Ministry" },
  { value: "WORSHIP", label: "Worship Team" },
  { value: "MEDIA", label: "Media Team" },
  { value: "PRAYER", label: "Prayer Intercessors" },
  { value: "VOLUNTEER", label: "Volunteer / Ministry Team" },
] as const;

export const LIFE_GROUP_CATEGORY_LABELS: Record<string, string> = Object.fromEntries([
  ...LIFE_GROUP_CATEGORIES.map((c) => [c.value, c.label]),
  ["MINISTRY", "Volunteer / Ministry Team"],
]);

export function formatDisplayEmail(email?: string | null): string {
  if (!email) return "";
  if (
    email.endsWith("@noemail.churchone.local") ||
    email.endsWith("@phone.churchone.local")
  ) {
    return "";
  }
  return email;
}

export const PROVIDER_LABELS: Record<string, string> = {
  CASH: "Cash / In-Person",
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

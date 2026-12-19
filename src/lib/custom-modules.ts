export interface CustomModulesConfig {
  sermonsHub: boolean;
  pastoralBooking: boolean;
  privateDirectory: boolean;
}

export type CustomModuleKey = keyof CustomModulesConfig;

export interface CustomModuleMeta {
  key: CustomModuleKey;
  label: string;
  shortLabel: string;
  description: string;
  suggestedAddonPrice: string;
}

export const CUSTOM_MODULE_CATALOG: CustomModuleMeta[] = [
  {
    key: "sermonsHub",
    label: "Sermons & Livestream Hub",
    shortLabel: "Sermons",
    description:
      "Dedicated YouTube / Facebook Live video library, sermon series archive, and study notes exclusively for this church.",
    suggestedAddonPrice: "+₱149/mo add-on",
  },
  {
    key: "pastoralBooking",
    label: "Pastoral Care & Service Booking",
    shortLabel: "Bookings",
    description:
      "Online appointment booking for Pastoral Counseling, Baptism, House Blessing, Child Dedication, and Wedding Inquiries.",
    suggestedAddonPrice: "+₱149/mo add-on",
  },
  {
    key: "privateDirectory",
    label: "Private / Unlisted Church Mode",
    shortLabel: "Unlisted",
    description:
      "Hides this church from the public ChurchOne Directory so only people with their direct link or Welcome QR can open it.",
    suggestedAddonPrice: "Custom Privacy",
  },
];

export const DEFAULT_CUSTOM_MODULES: CustomModulesConfig = {
  sermonsHub: false,
  pastoralBooking: false,
  privateDirectory: false,
};

export function parseCustomModules(raw?: string | null): CustomModulesConfig {
  if (!raw) return { ...DEFAULT_CUSTOM_MODULES };
  try {
    const parsed = JSON.parse(raw) as Partial<CustomModulesConfig>;
    return {
      sermonsHub: Boolean(parsed.sermonsHub),
      pastoralBooking: Boolean(parsed.pastoralBooking),
      privateDirectory: Boolean(parsed.privateDirectory),
    };
  } catch {
    return { ...DEFAULT_CUSTOM_MODULES };
  }
}

export function serializeCustomModules(cfg: CustomModulesConfig): string {
  return JSON.stringify({
    sermonsHub: Boolean(cfg.sermonsHub),
    pastoralBooking: Boolean(cfg.pastoralBooking),
    privateDirectory: Boolean(cfg.privateDirectory),
  });
}

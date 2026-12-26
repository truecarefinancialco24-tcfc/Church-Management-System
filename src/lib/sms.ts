import { getCloudflareContext } from "@opennextjs/cloudflare";

export type SmsProviderName =
  | "Android SMS Gateway"
  | "Semaphore PH"
  | "SMS Webhook"
  | "Twilio"
  | "Not Configured";

export interface SmsGatewayStatus {
  configured: boolean;
  provider: SmsProviderName;
  senderName: string;
}

export interface SendSmsResult {
  sent: boolean;
  skipped?: boolean;
  provider?: SmsProviderName;
  error?: string;
}

function readRuntimeEnv(key: string): string {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    const val = env?.[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  } catch {
    // Local Node fallback
  }
  return (process.env[key] || "").trim();
}

/**
 * Normalizes Philippine and international mobile numbers to E.164 format.
 * Examples:
 *  - "0936-730-1620"  -> "+639367301620"
 *  - "9367301620"     -> "+639367301620"
 *  - "639367301620"   -> "+639367301620"
 *  - "+63 936 7301620" -> "+639367301620"
 *  - "+14155551234"   -> "+14155551234"
 */
export function normalizePhoneNumber(raw?: string | null): string | null {
  if (!raw) return null;
  // Strip ALL non-digit characters (including hidden Unicode copy-paste marks, en-dashes, spaces) except leading '+'
  const trimmed = raw.trim();
  const hasLeadingPlus = trimmed.startsWith("+");
  const digitsOnly = trimmed.replace(/\D/g, "");
  if (!digitsOnly) return null;
  const cleaned = hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;

  // Philippine formats (including accidental +6309... / 6309... / 00639...)
  if (/^\+?00639\d{9}$/.test(cleaned)) {
    return `+63${digitsOnly.slice(-10)}`;
  }
  if (/^\+?6309\d{9}$/.test(cleaned)) {
    return `+63${digitsOnly.slice(-10)}`;
  }
  if (/^09\d{9}$/.test(digitsOnly)) {
    return `+63${digitsOnly.slice(1)}`;
  }
  if (/^9\d{9}$/.test(digitsOnly)) {
    return `+63${digitsOnly}`;
  }
  if (/^639\d{9}$/.test(digitsOnly)) {
    return `+${digitsOnly}`;
  }

  // Generic international E.164 (+ followed by 8-15 digits)
  if (hasLeadingPlus && /^\+\d{8,15}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

/**
 * Generates common stored variants for matching existing users who may have
 * saved their phone as 0936-730-1620, 09367301620, 639367301620, or +639367301620.
 */
export function phoneLookupVariants(raw: string): string[] {
  const variants = new Set<string>();
  const trimmed = raw.trim();
  if (trimmed) variants.add(trimmed);

  const normalized = normalizePhoneNumber(raw);
  if (normalized) {
    variants.add(normalized);
    variants.add(normalized.replace(/^\+/, ""));
    if (normalized.startsWith("+639") && normalized.length === 13) {
      const local = `0${normalized.slice(3)}`; // 09XXXXXXXXX
      variants.add(local);
      variants.add(`${local.slice(0, 4)}-${local.slice(4, 7)}-${local.slice(7)}`);
      variants.add(`${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`);
    }
  }
  return Array.from(variants);
}

/** Format +639367301620 -> 0936-730-1620 for clean PH display */
export function formatDisplayPhone(phone?: string | null): string {
  if (!phone) return "";
  const norm = normalizePhoneNumber(phone);
  if (norm && norm.startsWith("+639") && norm.length === 13) {
    const local = `0${norm.slice(3)}`;
    return `${local.slice(0, 4)}-${local.slice(4, 7)}-${local.slice(7)}`;
  }
  return phone;
}

export function isEmailIdentifier(value: string): boolean {
  return value.trim().includes("@");
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function getSmsStatus(): SmsGatewayStatus {
  const smsGateUser = readRuntimeEnv("SMSGATE_USERNAME");
  const smsGatePass = readRuntimeEnv("SMSGATE_PASSWORD");
  const semaphoreKey = readRuntimeEnv("SEMAPHORE_API_KEY");
  const webhookUrl = readRuntimeEnv("SMS_WEBHOOK_URL");
  const twilioSid = readRuntimeEnv("TWILIO_ACCOUNT_SID");
  const twilioToken = readRuntimeEnv("TWILIO_AUTH_TOKEN");
  const twilioFrom = readRuntimeEnv("TWILIO_FROM_NUMBER");
  const senderName = readRuntimeEnv("SMS_SENDER_NAME") || "ChurchOne";

  if (smsGateUser && smsGatePass) {
    return {
      configured: true,
      provider: "Android SMS Gateway",
      senderName: "Your Android SIM",
    };
  }
  if (semaphoreKey) {
    return { configured: true, provider: "Semaphore PH", senderName };
  }
  if (webhookUrl) {
    return { configured: true, provider: "SMS Webhook", senderName };
  }
  if (twilioSid && twilioToken && twilioFrom) {
    return { configured: true, provider: "Twilio", senderName: twilioFrom };
  }
  return { configured: false, provider: "Not Configured", senderName };
}

export async function sendSmsMessage(params: {
  toPhone: string;
  message: string;
  code?: string;
  purpose?: string;
}): Promise<SendSmsResult> {
  const normalized = normalizePhoneNumber(params.toPhone);
  if (!normalized) {
    return { sent: false, error: "Invalid mobile number format." };
  }

  // 1. Android SMS Gateway (sms-gate.app — Free/Unli-Text SIM on spare Android phone)
  const smsGateUser = readRuntimeEnv("SMSGATE_USERNAME");
  const smsGatePass = readRuntimeEnv("SMSGATE_PASSWORD");
  if (smsGateUser && smsGatePass) {
    try {
      const apiUrl =
        readRuntimeEnv("SMSGATE_API_URL") ||
        "https://api.sms-gate.app/3rdparty/v1/messages";
      const simNumberRaw = readRuntimeEnv("SMSGATE_SIM_NUMBER");
      const simNumber = simNumberRaw ? Number(simNumberRaw) : undefined;
      const auth = btoa(`${smsGateUser}:${smsGatePass}`);

      const payload: Record<string, unknown> = {
        textMessage: { text: params.message },
        phoneNumbers: [normalized],
      };
      if (simNumber && !Number.isNaN(simNumber)) {
        payload.simNumber = simNumber;
      }

      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          sent: false,
          provider: "Android SMS Gateway",
          error:
            errText ||
            `Android SMS Gateway error (HTTP ${res.status}). Check SMSGATE_USERNAME & SMSGATE_PASSWORD and ensure Cloud Server is ON in the app.`,
        };
      }
      return { sent: true, provider: "Android SMS Gateway" };
    } catch (err) {
      return {
        sent: false,
        provider: "Android SMS Gateway",
        error:
          err instanceof Error
            ? err.message
            : "Network error contacting Android SMS Gateway",
      };
    }
  }

  // 2. Semaphore PH (Official Philippine SMS Gateway)
  const semaphoreKey = readRuntimeEnv("SEMAPHORE_API_KEY");
  if (semaphoreKey) {
    try {
      const senderName = readRuntimeEnv("SMS_SENDER_NAME");
      const phLocal = normalized.startsWith("+63")
        ? `0${normalized.slice(3)}`
        : normalized;
      const body = new URLSearchParams({
        apikey: semaphoreKey,
        number: phLocal,
        message: params.message,
        ...(senderName ? { sendername: senderName } : {}),
      });
      const res = await fetch("https://api.semaphore.co/api/v4/otp", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          sent: false,
          provider: "Semaphore PH",
          error: errText || `Semaphore SMS error (HTTP ${res.status})`,
        };
      }
      return { sent: true, provider: "Semaphore PH" };
    } catch (err) {
      return {
        sent: false,
        provider: "Semaphore PH",
        error:
          err instanceof Error
            ? err.message
            : "Network error contacting Semaphore SMS",
      };
    }
  }

  // 3. Custom SMS Webhook
  const webhookUrl = readRuntimeEnv("SMS_WEBHOOK_URL");
  if (webhookUrl) {
    try {
      const webhookSecret = readRuntimeEnv("SMS_WEBHOOK_SECRET");
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(webhookSecret ? { "X-Webhook-Secret": webhookSecret } : {}),
        },
        body: JSON.stringify({
          secret: webhookSecret || undefined,
          to: normalized,
          phone: normalized,
          code: params.code,
          message: params.message,
          purpose: params.purpose || "SIGNUP_PHONE",
        }),
      });
      if (!res.ok) {
        return {
          sent: false,
          provider: "SMS Webhook",
          error: `SMS Webhook error (HTTP ${res.status})`,
        };
      }
      return { sent: true, provider: "SMS Webhook" };
    } catch (err) {
      return {
        sent: false,
        provider: "SMS Webhook",
        error:
          err instanceof Error
            ? err.message
            : "Network error contacting SMS Webhook",
      };
    }
  }

  // 4. Twilio SMS
  const twilioSid = readRuntimeEnv("TWILIO_ACCOUNT_SID");
  const twilioToken = readRuntimeEnv("TWILIO_AUTH_TOKEN");
  const twilioFrom = readRuntimeEnv("TWILIO_FROM_NUMBER");
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const auth = btoa(`${twilioSid}:${twilioToken}`);
      const form = new URLSearchParams({
        To: normalized,
        From: twilioFrom,
        Body: params.message,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      if (!res.ok) {
        return {
          sent: false,
          provider: "Twilio",
          error: `Twilio SMS error (HTTP ${res.status})`,
        };
      }
      return { sent: true, provider: "Twilio" };
    } catch (err) {
      return {
        sent: false,
        provider: "Twilio",
        error:
          err instanceof Error ? err.message : "Network error contacting Twilio",
      };
    }
  }

  return {
    sent: false,
    skipped: true,
    provider: "Not Configured",
    error:
      "SMS OTP Gateway is not connected yet. Add SMSGATE_USERNAME & SMSGATE_PASSWORD in Cloudflare Worker Secrets.",
  };
}

export async function sendOtpSms(params: {
  toPhone: string;
  code: string;
  purpose?: "SIGNUP_PHONE" | "PASSWORD_RESET";
}): Promise<SendSmsResult> {
  const isReset = params.purpose === "PASSWORD_RESET";
  const message = isReset
    ? `ChurchOne: Your password reset OTP is ${params.code}. Valid for 10 minutes. Do not share this code.`
    : `ChurchOne: Your account verification code is ${params.code}. Valid for 10 minutes. Do not share this code.`;

  return sendSmsMessage({
    toPhone: params.toPhone,
    message,
    code: params.code,
    purpose: params.purpose || "SIGNUP_PHONE",
  });
}

export async function sendTestSms(toPhone: string): Promise<SendSmsResult> {
  return sendSmsMessage({
    toPhone,
    message:
      "ChurchOne Test SMS: Success! Your Android Unli-Text SMS Gateway is connected and ready to send 6-digit OTP verification codes.",
    purpose: "TEST",
  });
}

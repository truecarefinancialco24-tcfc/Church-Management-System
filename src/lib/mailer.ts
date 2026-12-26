import { getCloudflareContext } from "@opennextjs/cloudflare";
import { prisma } from "@/lib/prisma";

interface MailerEnvConfig {
  gmailWebhookUrl: string;
  gmailWebhookSecret: string;
  resendApiKey: string;
  brevoApiKey: string;
  senderEmail: string;
  senderName: string;
  appUrl: string;
}

export type MailerProviderName =
  | "Gmail (Apps Script)"
  | "Resend"
  | "Brevo"
  | "Not Configured";

export interface MailerStatus {
  configured: boolean;
  provider: MailerProviderName;
  senderEmail: string;
  senderName: string;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  provider?: MailerProviderName;
  messageId?: string;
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
    // Local Node runtime fallback
  }
  return (process.env[key] || "").trim();
}

function getMailerConfig(): MailerEnvConfig {
  return {
    gmailWebhookUrl: readRuntimeEnv("GMAIL_WEBHOOK_URL"),
    gmailWebhookSecret: readRuntimeEnv("GMAIL_WEBHOOK_SECRET"),
    resendApiKey: readRuntimeEnv("RESEND_API_KEY"),
    brevoApiKey: readRuntimeEnv("BREVO_API_KEY"),
    senderEmail:
      readRuntimeEnv("MAIL_SENDER_EMAIL") ||
      readRuntimeEnv("BREVO_SENDER_EMAIL") ||
      "newbornchurch21@gmail.com",
    senderName:
      readRuntimeEnv("MAIL_SENDER_NAME") ||
      readRuntimeEnv("BREVO_SENDER_NAME") ||
      "ChurchOne",
    appUrl:
      readRuntimeEnv("APP_URL") || "https://church-one.fynx-ph.workers.dev",
  };
}

export function getMailerStatus(): MailerStatus {
  const cfg = getMailerConfig();
  let provider: MailerProviderName = "Not Configured";
  if (cfg.gmailWebhookUrl) {
    provider = "Gmail (Apps Script)";
  } else if (cfg.resendApiKey) {
    provider = "Resend";
  } else if (cfg.brevoApiKey) {
    provider = "Brevo";
  }

  return {
    configured: provider !== "Not Configured",
    provider,
    senderEmail: cfg.senderEmail,
    senderName: cfg.senderName,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapBrandedEmail(title: string, bodyHtml: string, appUrl: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#090b10;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#e2e8f0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#090b10;padding:28px 14px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#141821;border:1px solid rgba(255,255,255,0.1);border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);background:linear-gradient(135deg,#1d170c,#141821);">
              <div style="font-size:18px;font-weight:800;letter-spacing:1.5px;color:#ffffff;">
                CHURCH<span style="color:#e5b454;">ONE</span>
              </div>
              <div style="margin-top:4px;font-size:12px;color:#e5b454;">${escapeHtml(title)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:1.6;color:#cbd5e1;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:#64748b;text-align:center;">
              Sent securely by <a href="${escapeHtml(appUrl)}" style="color:#e5b454;text-decoration:none;font-weight:700;">ChurchOne</a> • All-in-One Church Management Platform
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendViaGmailWebhook(
  cfg: MailerEnvConfig,
  recipients: string[],
  subject: string,
  html: string,
  text?: string
): Promise<SendEmailResult> {
  try {
    const res = await fetch(cfg.gmailWebhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        Accept: "application/json",
      },
      redirect: "follow",
      body: JSON.stringify({
        secret: cfg.gmailWebhookSecret,
        to: recipients.join(","),
        subject,
        html,
        text: text || subject,
        senderName: cfg.senderName,
      }),
    });

    const rawText = await res.text();
    let parsed: { ok?: boolean; error?: string } = {};
    try {
      parsed = JSON.parse(rawText) as { ok?: boolean; error?: string };
    } catch {
      if (rawText.includes("<title>Sign in") || rawText.includes("accounts.google.com")) {
        return {
          sent: false,
          provider: "Gmail (Apps Script)",
          error:
            'Google Apps Script asked for sign-in. Make sure "Who has access" is set to "Anyone" when deploying the Web App.',
        };
      }
      return {
        sent: false,
        provider: "Gmail (Apps Script)",
        error: `Unexpected response from Google Apps Script (HTTP ${res.status}).`,
      };
    }

    if (!res.ok || !parsed.ok) {
      return {
        sent: false,
        provider: "Gmail (Apps Script)",
        error: parsed.error || `Gmail Apps Script error (HTTP ${res.status})`,
      };
    }

    return {
      sent: true,
      provider: "Gmail (Apps Script)",
      messageId: `gmail-${Date.now()}`,
    };
  } catch (err) {
    console.error("Gmail Apps Script send error:", err);
    return {
      sent: false,
      provider: "Gmail (Apps Script)",
      error: err instanceof Error ? err.message : "Network error contacting Gmail webhook",
    };
  }
}

async function sendViaResend(
  cfg: MailerEnvConfig,
  recipients: string[],
  subject: string,
  html: string,
  text?: string
): Promise<SendEmailResult> {
  try {
    const fromAddr = cfg.senderEmail.endsWith("@gmail.com")
      ? `${cfg.senderName} <onboarding@resend.dev>`
      : `${cfg.senderName} <${cfg.senderEmail}>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddr,
        to: recipients,
        subject,
        html,
        ...(text ? { text } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
    };
    if (!res.ok) {
      return {
        sent: false,
        provider: "Resend",
        error: data.message || `Resend API error (${res.status})`,
      };
    }
    return { sent: true, provider: "Resend", messageId: data.id };
  } catch (err) {
    return {
      sent: false,
      provider: "Resend",
      error: err instanceof Error ? err.message : "Network error sending via Resend",
    };
  }
}

async function sendViaBrevo(
  cfg: MailerEnvConfig,
  recipients: string[],
  subject: string,
  html: string,
  text?: string
): Promise<SendEmailResult> {
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": cfg.brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: cfg.senderName, email: cfg.senderEmail },
        to: recipients.map((email) => ({ email })),
        subject,
        htmlContent: html,
        ...(text ? { textContent: text } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      messageId?: string;
      message?: string;
    };
    if (!res.ok) {
      return {
        sent: false,
        provider: "Brevo",
        error: data.message || `Brevo API error (${res.status})`,
      };
    }
    return { sent: true, provider: "Brevo", messageId: data.messageId };
  } catch (err) {
    return {
      sent: false,
      provider: "Brevo",
      error: err instanceof Error ? err.message : "Network error sending via Brevo",
    };
  }
}

export async function sendEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}): Promise<SendEmailResult> {
  const cfg = getMailerConfig();
  const recipients = (Array.isArray(params.to) ? params.to : [params.to])
    .map((e) => e.trim())
    .filter((e) => e.includes("@"));

  if (recipients.length === 0) {
    return { sent: false, skipped: true, error: "No valid recipient email." };
  }

  if (cfg.gmailWebhookUrl) {
    return sendViaGmailWebhook(
      cfg,
      recipients,
      params.subject,
      params.html,
      params.text
    );
  }
  if (cfg.resendApiKey) {
    return sendViaResend(
      cfg,
      recipients,
      params.subject,
      params.html,
      params.text
    );
  }
  if (cfg.brevoApiKey) {
    return sendViaBrevo(
      cfg,
      recipients,
      params.subject,
      params.html,
      params.text
    );
  }

  return {
    sent: false,
    skipped: true,
    error:
      "Email sender is not configured yet. Add GMAIL_WEBHOOK_URL in Cloudflare Worker Secrets.",
  };
}

export function generateSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const num = arr[0] % 1_000_000;
  return String(num).padStart(6, "0");
}

export async function hashOtpCode(email: string, code: string): Promise<string> {
  const payload = `${email.trim().toLowerCase()}:${code.trim()}:churchone-otp-v1`;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(payload)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function getSuperAdminEmails(): Promise<string[]> {
  try {
    const admins = await prisma.user.findMany({
      where: { isPlatformAdmin: true },
      select: { email: true },
    });
    return admins.map((a) => a.email).filter(Boolean);
  } catch {
    return [];
  }
}

export async function sendOtpEmail(params: {
  toEmail: string;
  code: string;
  purpose?: "PASSWORD_RESET" | "VERIFY_EMAIL";
}): Promise<SendEmailResult> {
  const cfg = getMailerConfig();
  const isReset = (params.purpose || "PASSWORD_RESET") === "PASSWORD_RESET";
  const subject = isReset
    ? `${params.code} — ChurchOne Password Reset OTP`
    : `${params.code} — ChurchOne Verification Code`;

  const bodyHtml = `
    <p style="margin:0 0 12px;">Hello,</p>
    <p style="margin:0 0 18px;">
      ${
        isReset
          ? "We received a request to reset your ChurchOne password. Enter the 6-digit OTP code below to continue:"
          : "Enter the 6-digit verification code below to confirm your ChurchOne email:"
      }
    </p>
    <div style="margin:20px 0;padding:18px;text-align:center;background:#0b0e15;border:1px solid rgba(229,180,84,0.45);border-radius:14px;">
      <span style="font-family:monospace;font-size:32px;font-weight:800;letter-spacing:10px;color:#e5b454;">${escapeHtml(
        params.code
      )}</span>
    </div>
    <p style="margin:0;font-size:12px;color:#94a3b8;">
      This code expires in <strong>10 minutes</strong>. If you did not request this, you can safely ignore this email.
    </p>
  `;

  return sendEmail({
    to: params.toEmail,
    subject,
    html: wrapBrandedEmail(
      isReset ? "Password Reset OTP" : "Email Verification OTP",
      bodyHtml,
      cfg.appUrl
    ),
    text: `Your ChurchOne OTP code is: ${params.code} (valid for 10 minutes).`,
  });
}

export async function sendTestEmail(toEmail: string): Promise<SendEmailResult> {
  const cfg = getMailerConfig();
  const status = getMailerStatus();
  const bodyHtml = `
    <p style="margin:0 0 12px;">Success! Your <strong>${escapeHtml(
      status.provider
    )}</strong> email connection is active.</p>
    <p style="margin:0 0 12px;">ChurchOne can now send:</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li>6-Digit Email OTP for Forgot Password &amp; account security</li>
      <li>Super Admin alerts for new church signups, Advance/Pro upgrade payments &amp; custom feature requests</li>
      <li>Church welcome &amp; subscription approval emails</li>
    </ul>
    <p style="margin:0;font-size:12px;color:#94a3b8;">
      Sender: <strong>${escapeHtml(cfg.senderName)} &lt;${escapeHtml(
        cfg.senderEmail
      )}&gt;</strong>
    </p>
  `;

  return sendEmail({
    to: toEmail,
    subject: "ChurchOne — Direct Gmail & OTP Test Successful",
    html: wrapBrandedEmail("Email & OTP System Connected", bodyHtml, cfg.appUrl),
    text: "Success! Your ChurchOne Direct Gmail & OTP integration is working.",
  });
}

export async function notifySuperAdminNewChurch(params: {
  churchName: string;
  slug: string;
  city?: string | null;
  creatorName: string;
  creatorEmail: string;
}): Promise<void> {
  const admins = await getSuperAdminEmails();
  if (admins.length === 0) return;
  const cfg = getMailerConfig();
  const churchUrl = `${cfg.appUrl}/c/${params.slug}`;

  const bodyHtml = `
    <p style="margin:0 0 12px;">A new church workspace has registered on <strong>ChurchOne</strong>:</p>
    <div style="background:#0b0e15;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Church:</strong> ${escapeHtml(params.churchName)}</p>
      <p style="margin:0 0 6px;"><strong>Link:</strong> <a href="${escapeHtml(churchUrl)}" style="color:#e5b454;">${escapeHtml(churchUrl)}</a></p>
      ${params.city ? `<p style="margin:0 0 6px;"><strong>City:</strong> ${escapeHtml(params.city)}</p>` : ""}
      <p style="margin:0;"><strong>Created by:</strong> ${escapeHtml(params.creatorName)} (${escapeHtml(params.creatorEmail)})</p>
    </div>
    <p style="margin:14px 0 0;">
      <a href="${escapeHtml(cfg.appUrl)}/super-admin" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">Open Super Admin Dashboard</a>
    </p>
  `;

  await sendEmail({
    to: admins,
    subject: `New Church Registered: ${params.churchName}`,
    html: wrapBrandedEmail("New Church Registration Alert", bodyHtml, cfg.appUrl),
  });
}

export async function sendChurchWelcomeEmail(params: {
  toEmail: string;
  fullName: string;
  churchName: string;
  slug: string;
}): Promise<void> {
  const cfg = getMailerConfig();
  const churchUrl = `${cfg.appUrl}/c/${params.slug}`;
  const bodyHtml = `
    <p style="margin:0 0 12px;">Hi ${escapeHtml(params.fullName)},</p>
    <p style="margin:0 0 14px;">Congratulations! Your church workspace <strong>${escapeHtml(
      params.churchName
    )}</strong> is now live on ChurchOne (6 Months Free Basic Starter).</p>
    <p style="margin:14px 0;">
      <a href="${escapeHtml(churchUrl)}" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">Open Your Church App</a>
    </p>
    <p style="margin:0;font-size:12px;color:#94a3b8;">Direct link: ${escapeHtml(churchUrl)}</p>
  `;

  await sendEmail({
    to: params.toEmail,
    subject: `Welcome to ChurchOne — ${params.churchName} is Live!`,
    html: wrapBrandedEmail("Church Workspace Created", bodyHtml, cfg.appUrl),
  });
}

export async function notifySuperAdminUpgradePayment(params: {
  churchName: string;
  slug: string;
  planTier: string;
  billingCycle: string;
  amount: number;
  paymentMethod: string;
  referenceNo: string;
  submittedByName: string;
}): Promise<void> {
  const admins = await getSuperAdminEmails();
  if (admins.length === 0) return;
  const cfg = getMailerConfig();

  const bodyHtml = `
    <p style="margin:0 0 12px;">A church submitted a subscription upgrade payment awaiting your approval:</p>
    <div style="background:#0b0e15;border:1px solid rgba(229,180,84,0.35);border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Church:</strong> ${escapeHtml(params.churchName)} (/c/${escapeHtml(params.slug)})</p>
      <p style="margin:0 0 6px;"><strong>Plan:</strong> ${escapeHtml(params.planTier)} (${escapeHtml(params.billingCycle)})</p>
      <p style="margin:0 0 6px;"><strong>Amount:</strong> PHP ${params.amount.toLocaleString()}</p>
      <p style="margin:0 0 6px;"><strong>Payment:</strong> ${escapeHtml(params.paymentMethod)} • Ref: <code>${escapeHtml(params.referenceNo)}</code></p>
      <p style="margin:0;"><strong>Submitted by:</strong> ${escapeHtml(params.submittedByName)}</p>
    </div>
    <p style="margin:14px 0 0;">
      <a href="${escapeHtml(cfg.appUrl)}/super-admin" style="display:inline-block;background:#10b981;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">Review &amp; Approve Payment</a>
    </p>
  `;

  await sendEmail({
    to: admins,
    subject: `Upgrade Approval Needed: ${params.churchName} (${params.planTier} — PHP ${params.amount.toLocaleString()})`,
    html: wrapBrandedEmail("Pending Upgrade Approval", bodyHtml, cfg.appUrl),
  });
}

export async function sendUpgradeApprovedEmail(params: {
  toEmail: string;
  churchName: string;
  slug: string;
  planTier: string;
  billingCycle: string;
  expiresAt: Date;
}): Promise<void> {
  const cfg = getMailerConfig();
  const churchUrl = `${cfg.appUrl}/c/${params.slug}`;

  const bodyHtml = `
    <p style="margin:0 0 12px;">Great news! Your subscription payment for <strong>${escapeHtml(
      params.churchName
    )}</strong> has been verified and approved.</p>
    <div style="background:#0b0e15;border:1px solid rgba(16,185,129,0.4);border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Active Plan:</strong> ${escapeHtml(params.planTier)} (${escapeHtml(params.billingCycle)})</p>
      <p style="margin:0;"><strong>Valid Until:</strong> ${params.expiresAt.toDateString()}</p>
    </div>
    <p style="margin:14px 0 0;">
      <a href="${escapeHtml(churchUrl)}" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">Open Your Upgraded Church App</a>
    </p>
  `;

  await sendEmail({
    to: params.toEmail,
    subject: `${params.churchName} — ${params.planTier} Plan Activated!`,
    html: wrapBrandedEmail("Subscription Approved & Active", bodyHtml, cfg.appUrl),
  });
}

export async function notifySuperAdminFeatureRequest(params: {
  churchName: string;
  slug: string;
  title: string;
  category: string;
  priority: string;
  description: string;
  submittedByName: string;
}): Promise<void> {
  const admins = await getSuperAdminEmails();
  if (admins.length === 0) return;
  const cfg = getMailerConfig();

  const bodyHtml = `
    <p style="margin:0 0 12px;">A church submitted a new <strong>Custom Feature / Add-On Request</strong>:</p>
    <div style="background:#0b0e15;border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Church:</strong> ${escapeHtml(params.churchName)} (/c/${escapeHtml(params.slug)})</p>
      <p style="margin:0 0 6px;"><strong>Title:</strong> ${escapeHtml(params.title)}</p>
      <p style="margin:0 0 6px;"><strong>Category / Priority:</strong> ${escapeHtml(params.category)} • ${escapeHtml(params.priority)}</p>
      <p style="margin:0 0 6px;"><strong>From:</strong> ${escapeHtml(params.submittedByName)}</p>
      <p style="margin:8px 0 0;white-space:pre-line;color:#cbd5e1;">${escapeHtml(params.description)}</p>
    </div>
    <p style="margin:14px 0 0;">
      <a href="${escapeHtml(cfg.appUrl)}/super-admin" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">View in Feature Requests Inbox</a>
    </p>
  `;

  await sendEmail({
    to: admins,
    subject: `Custom Feature Request: ${params.title} (${params.churchName})`,
    html: wrapBrandedEmail("New Custom Feature Request", bodyHtml, cfg.appUrl),
  });
}

export async function sendRenewalReminderEmail(params: {
  toEmails: string[];
  churchName: string;
  slug: string;
  planTier: string;
  stage: "7D" | "3D" | "1D" | "GRACE" | "LOCKED";
  daysRemaining: number | null;
  graceDaysLeft: number;
  expiresAtIso: string | null;
  lockDateIso: string | null;
}): Promise<SendEmailResult> {
  const cfg = getMailerConfig();
  const churchUrl = `${cfg.appUrl}/c/${params.slug}`;
  const expiresLabel = params.expiresAtIso
    ? new Date(params.expiresAtIso).toDateString()
    : "soon";
  const lockLabel = params.lockDateIso
    ? new Date(params.lockDateIso).toDateString()
    : "soon";

  let subject = "";
  let bannerTitle = "";
  let headline = "";
  let details = "";

  if (params.stage === "LOCKED") {
    subject = `Action Required: ${params.churchName} Workspace is Paused — Renew Now`;
    bannerTitle = "Subscription Expired — Workspace Paused";
    headline = `Your <strong>${escapeHtml(params.planTier)}</strong> plan for <strong>${escapeHtml(
      params.churchName
    )}</strong> has expired and the 3-day grace period has ended.`;
    details = `Your church workspace is currently paused for members, but <strong>100% of your church records, members, giving logs, and settings are completely safe</strong>. Sign in as Pastor/Admin to renew via GCash, Maya, or Bank Transfer and unlock your app immediately once approved.`;
  } else if (params.stage === "GRACE") {
    subject = `URGENT: ${params.churchName} Subscription Expired (${params.graceDaysLeft}d Grace Period Left)`;
    bannerTitle = "Grace Period — Renew Before Lock";
    headline = `Your <strong>${escapeHtml(params.planTier)}</strong> plan expired on <strong>${escapeHtml(
      expiresLabel
    )}</strong>.`;
    details = `You have <strong>${params.graceDaysLeft} day${
      params.graceDaysLeft === 1 ? "" : "s"
    } left</strong> in your grace period. Your workspace will pause on <strong>${escapeHtml(
      lockLabel
    )}</strong> unless renewed. Renew now to keep Sunday attendance, giving, and church access uninterrupted.`;
  } else {
    const d = params.daysRemaining ?? 7;
    subject = `Renewal Reminder: ${params.churchName} (${params.planTier}) expires in ${d} day${
      d === 1 ? "" : "s"
    }`;
    bannerTitle = "Upcoming Subscription Renewal";
    headline = `Your <strong>${escapeHtml(params.planTier)}</strong> plan for <strong>${escapeHtml(
      params.churchName
    )}</strong> will expire in <strong>${d} day${d === 1 ? "" : "s"}</strong> (${escapeHtml(
      expiresLabel
    )}).`;
    details = `Renew early (Save <strong>30%</strong> with Yearly billing!) so your church leadership and congregation enjoy zero interruption.`;
  }

  const bodyHtml = `
    <p style="margin:0 0 12px;">${headline}</p>
    <p style="margin:0 0 16px;color:#cbd5e1;">${details}</p>
    <div style="background:#0b0e15;border:1px solid rgba(229,180,84,0.35);border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Church:</strong> ${escapeHtml(params.churchName)}</p>
      <p style="margin:0 0 6px;"><strong>Current Plan:</strong> ${escapeHtml(params.planTier)}</p>
      <p style="margin:0;"><strong>Expiry Date:</strong> ${escapeHtml(expiresLabel)}</p>
    </div>
    <p style="margin:16px 0 0;">
      <a href="${escapeHtml(churchUrl)}" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:11px 20px;border-radius:10px;font-size:13px;">Open Church App &amp; Renew Plan</a>
    </p>
  `;

  return sendEmail({
    to: params.toEmails,
    subject,
    html: wrapBrandedEmail(bannerTitle, bodyHtml, cfg.appUrl),
    text: `${params.churchName} (${params.planTier}) renewal notice. Open ${churchUrl} to renew.`,
  });
}

export async function sendChurchBackupEmail(params: {
  toEmail: string;
  churchName: string;
  slug: string;
  city?: string | null;
  planTier: string;
  summary: {
    totalMembers: number;
    totalLifeGroups: number;
    totalEvents: number;
    totalAttendanceRecords: number;
    verifiedIncome: number;
    totalExpenses: number;
    netBalance: number;
  };
  memberRows: Array<{
    fullName: string;
    email: string;
    phone: string | null;
    role: string;
    memberStatus: string;
  }>;
  recentDonations: Array<{
    donorName: string;
    amount: number;
    fundName: string;
    status: string;
    createdAt: string;
  }>;
  isFinalBeforeDelete?: boolean;
}): Promise<SendEmailResult> {
  const cfg = getMailerConfig();
  const churchUrl = `${cfg.appUrl}/c/${params.slug}`;
  const dateLabel = new Date().toDateString();

  const memberTableRows = params.memberRows
    .slice(0, 100)
    .map(
      (m) =>
        `<tr>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#fff;">${escapeHtml(m.fullName)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#cbd5e1;">${escapeHtml(m.email)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#e5b454;">${escapeHtml(m.role)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#94a3b8;">${escapeHtml(m.memberStatus)}</td>
        </tr>`
    )
    .join("");

  const donationRowsHtml = params.recentDonations
    .slice(0, 50)
    .map(
      (d) =>
        `<tr>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#fff;">${escapeHtml(d.donorName)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#cbd5e1;">${escapeHtml(d.fundName)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#10b981;font-weight:700;">PHP ${d.amount.toLocaleString()}</td>
          <td style="padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08);color:#94a3b8;">${escapeHtml(d.status)}</td>
        </tr>`
    )
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      ${
        params.isFinalBeforeDelete
          ? `Here is the <strong>Final Archive &amp; Backup Report</strong> for <strong>${escapeHtml(params.churchName)}</strong> generated on ${escapeHtml(dateLabel)} prior to workspace deletion.`
          : `Here is your <strong>Church Executive Backup &amp; Summary Report</strong> for <strong>${escapeHtml(params.churchName)}</strong> (${escapeHtml(dateLabel)}). You can save or archive this email directly in Gmail / Google Drive.`
      }
    </p>

    <div style="background:#0b0e15;border:1px solid rgba(229,180,84,0.35);border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Church:</strong> ${escapeHtml(params.churchName)}${params.city ? ` (${escapeHtml(params.city)})` : ""} • ${escapeHtml(params.planTier)}</p>
      <p style="margin:0 0 6px;"><strong>Members:</strong> ${params.summary.totalMembers} • <strong>Life Groups:</strong> ${params.summary.totalLifeGroups} • <strong>Events:</strong> ${params.summary.totalEvents}</p>
      <p style="margin:0 0 6px;"><strong>Attendance Records:</strong> ${params.summary.totalAttendanceRecords}</p>
      <p style="margin:0;"><strong>Verified Giving:</strong> PHP ${params.summary.verifiedIncome.toLocaleString()} • <strong>Expenses:</strong> PHP ${params.summary.totalExpenses.toLocaleString()} • <strong>Net Balance:</strong> <span style="color:#10b981;font-weight:700;">PHP ${params.summary.netBalance.toLocaleString()}</span></p>
    </div>

    ${
      memberTableRows
        ? `<h3 style="margin:18px 0 8px;font-size:13px;color:#e5b454;">Members Directory (${params.memberRows.length})</h3>
           <table width="100%" cellpadding="0" cellspacing="0" style="font-size:11px;border-collapse:collapse;background:#0b0e15;border-radius:10px;overflow:hidden;">
             <thead>
               <tr style="text-align:left;color:#94a3b8;background:#111520;">
                 <th style="padding:7px 8px;">Name</th>
                 <th style="padding:7px 8px;">Email</th>
                 <th style="padding:7px 8px;">Role</th>
                 <th style="padding:7px 8px;">Status</th>
               </tr>
             </thead>
             <tbody>${memberTableRows}</tbody>
           </table>`
        : ""
    }

    ${
      donationRowsHtml
        ? `<h3 style="margin:18px 0 8px;font-size:13px;color:#e5b454;">Giving &amp; Financial Records (${params.recentDonations.length})</h3>
           <table width="100%" cellpadding="0" cellspacing="0" style="font-size:11px;border-collapse:collapse;background:#0b0e15;border-radius:10px;overflow:hidden;">
             <thead>
               <tr style="text-align:left;color:#94a3b8;background:#111520;">
                 <th style="padding:7px 8px;">Donor</th>
                 <th style="padding:7px 8px;">Fund</th>
                 <th style="padding:7px 8px;">Amount</th>
                 <th style="padding:7px 8px;">Status</th>
               </tr>
             </thead>
             <tbody>${donationRowsHtml}</tbody>
           </table>`
        : ""
    }

    ${
      !params.isFinalBeforeDelete
        ? `<p style="margin:18px 0 0;">
             <a href="${escapeHtml(churchUrl)}" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:12px;">Open ${escapeHtml(params.churchName)} App</a>
           </p>`
        : ""
    }
  `;

  return sendEmail({
    to: params.toEmail,
    subject: params.isFinalBeforeDelete
      ? `Final Backup Archive — ${params.churchName} (${dateLabel})`
      : `ChurchOne Backup & Report — ${params.churchName} (${dateLabel})`,
    html: wrapBrandedEmail(
      params.isFinalBeforeDelete
        ? "Final Church Archive Backup"
        : "Church Data Backup & Report",
      bodyHtml,
      cfg.appUrl
    ),
    text: `${params.churchName} Backup (${dateLabel}) — Members: ${params.summary.totalMembers}, Verified Giving: PHP ${params.summary.verifiedIncome.toLocaleString()}, Expenses: PHP ${params.summary.totalExpenses.toLocaleString()}.`,
  });
}

export async function notifySuperAdminNewUser(params: {
  fullName: string;
  email: string;
  phone?: string | null;
  churchSlug?: string | null;
  accountStatus: string;
}): Promise<void> {
  const admins = await getSuperAdminEmails();
  if (admins.length === 0) return;
  const cfg = getMailerConfig();
  const isPhoneOnly =
    params.email.endsWith("@phone.churchone.local") ||
    params.email.endsWith("@noemail.churchone.local");
  const displayEmail = isPhoneOnly ? "(Phone-only sign-up)" : params.email;
  const isPending = params.accountStatus === "PENDING";

  const bodyHtml = `
    <p style="margin:0 0 12px;">A new user account was just created on <strong>ChurchOne</strong>:</p>
    <div style="background:#0b0e15;border:1px solid ${
      isPending ? "rgba(229,180,84,0.45)" : "rgba(255,255,255,0.1)"
    };border-radius:12px;padding:14px 16px;margin:14px 0;">
      <p style="margin:0 0 6px;"><strong>Full Name:</strong> ${escapeHtml(params.fullName)}</p>
      <p style="margin:0 0 6px;"><strong>Email:</strong> ${escapeHtml(displayEmail)}</p>
      ${
        params.phone
          ? `<p style="margin:0 0 6px;"><strong>Mobile Number:</strong> ${escapeHtml(params.phone)}</p>`
          : ""
      }
      ${
        params.churchSlug
          ? `<p style="margin:0 0 6px;"><strong>Joined via Church QR:</strong> /c/${escapeHtml(params.churchSlug)}</p>`
          : ""
      }
      <p style="margin:0;"><strong>Account Status:</strong> <span style="color:${
        isPending ? "#f59e0b" : "#10b981"
      };font-weight:700;">${escapeHtml(params.accountStatus)}</span></p>
    </div>
    <p style="margin:14px 0 0;">
      <a href="${escapeHtml(cfg.appUrl)}/super-admin" style="display:inline-block;background:#e5b454;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">${
        isPending ? "Review & Approve User in Super Admin" : "Manage Users in Super Admin"
      }</a>
    </p>
  `;

  await sendEmail({
    to: admins,
    subject: isPending
      ? `Approval Needed — New User: ${params.fullName}`
      : `New User Registered: ${params.fullName}`,
    html: wrapBrandedEmail(
      isPending ? "New User Awaiting Approval" : "New User Registration Alert",
      bodyHtml,
      cfg.appUrl
    ),
    text: `New user registered on ChurchOne: ${params.fullName} (${displayEmail}${
      params.phone ? `, ${params.phone}` : ""
    }) — Status: ${params.accountStatus}.`,
  });
}

export async function sendUserApprovedEmail(params: {
  toEmail: string;
  fullName: string;
}): Promise<void> {
  if (
    !params.toEmail ||
    params.toEmail.endsWith("@phone.churchone.local") ||
    params.toEmail.endsWith("@noemail.churchone.local")
  ) {
    return;
  }
  const cfg = getMailerConfig();
  const bodyHtml = `
    <p style="margin:0 0 12px;">Hi ${escapeHtml(params.fullName)},</p>
    <p style="margin:0 0 14px;">Good news! Your <strong>ChurchOne</strong> account has been <strong>approved and activated</strong> by the Platform Administrator.</p>
    <p style="margin:14px 0 0;">
      <a href="${escapeHtml(cfg.appUrl)}/auth" style="display:inline-block;background:#10b981;color:#090b10;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">Sign In to ChurchOne</a>
    </p>
  `;

  await sendEmail({
    to: params.toEmail,
    subject: "Your ChurchOne Account is Approved!",
    html: wrapBrandedEmail("Account Approved & Active", bodyHtml, cfg.appUrl),
    text: `Hi ${params.fullName}, your ChurchOne account has been approved! Sign in at ${cfg.appUrl}/auth.`,
  });
}

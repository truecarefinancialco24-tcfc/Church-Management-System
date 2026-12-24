import { prisma } from "@/lib/prisma";
import {
  getRenewalReminderStage,
  getSubscriptionLifecycle,
  RenewalReminderStage,
} from "@/lib/plans";
import {
  getMailerStatus,
  getSuperAdminEmails,
  sendRenewalReminderEmail,
} from "@/lib/mailer";

export interface RenewalDispatchOutcome {
  churchId: string;
  churchName: string;
  stage: RenewalReminderStage | null;
  sent: boolean;
  reason?: string;
}

/**
 * Checks a church's subscription lifecycle and dispatches a renewal reminder email
 * once per reminder stage (7D -> 3D -> 1D -> GRACE -> LOCKED).
 * When `force` is true (manual trigger from Super Admin), sends regardless of prior stage.
 */
export async function maybeSendChurchRenewalReminder(
  churchId: string,
  options?: { force?: boolean }
): Promise<RenewalDispatchOutcome> {
  const church = await prisma.church.findUnique({
    where: { id: churchId },
    select: {
      id: true,
      name: true,
      slug: true,
      planTier: true,
      planExpiresAt: true,
      contactEmail: true,
      lastReminderStage: true,
      memberships: {
        where: { role: { in: ["OWNER", "ADMIN"] } },
        select: { user: { select: { email: true } } },
        take: 5,
      },
    },
  });

  if (!church) {
    return {
      churchId,
      churchName: "Unknown",
      stage: null,
      sent: false,
      reason: "Church not found",
    };
  }

  const lifecycle = getSubscriptionLifecycle(church.planExpiresAt);
  const stage =
    getRenewalReminderStage(lifecycle) || (options?.force ? "7D" : null);

  if (!stage) {
    return {
      churchId: church.id,
      churchName: church.name,
      stage: null,
      sent: false,
      reason: "Subscription is not due for renewal yet",
    };
  }

  if (!options?.force && church.lastReminderStage === stage) {
    return {
      churchId: church.id,
      churchName: church.name,
      stage,
      sent: false,
      reason: `Reminder for stage ${stage} was already sent`,
    };
  }

  if (!getMailerStatus().configured) {
    return {
      churchId: church.id,
      churchName: church.name,
      stage,
      sent: false,
      reason: "Email mailer is not configured",
    };
  }

  const recipientSet = new Set<string>();
  if (church.contactEmail) recipientSet.add(church.contactEmail.trim().toLowerCase());
  for (const m of church.memberships) {
    if (m.user.email) recipientSet.add(m.user.email.trim().toLowerCase());
  }

  // Also include Super Admin when a church enters GRACE or LOCKED so the owner knows immediately
  if (stage === "GRACE" || stage === "LOCKED") {
    const admins = await getSuperAdminEmails();
    for (const a of admins) recipientSet.add(a.trim().toLowerCase());
  }

  const toEmails = Array.from(recipientSet);
  if (toEmails.length === 0) {
    return {
      churchId: church.id,
      churchName: church.name,
      stage,
      sent: false,
      reason: "No recipient email found for this church",
    };
  }

  const res = await sendRenewalReminderEmail({
    toEmails,
    churchName: church.name,
    slug: church.slug,
    planTier: church.planTier,
    stage,
    daysRemaining: lifecycle.daysRemaining,
    graceDaysLeft: lifecycle.graceDaysLeft,
    expiresAtIso: lifecycle.expiresAtIso,
    lockDateIso: lifecycle.lockDateIso,
  });

  if (res.sent) {
    await prisma.church.update({
      where: { id: church.id },
      data: {
        lastReminderStage: stage,
        lastReminderSentAt: new Date(),
      },
    });
    return {
      churchId: church.id,
      churchName: church.name,
      stage,
      sent: true,
    };
  }

  return {
    churchId: church.id,
    churchName: church.name,
    stage,
    sent: false,
    reason: res.error || "Failed to send reminder email",
  };
}

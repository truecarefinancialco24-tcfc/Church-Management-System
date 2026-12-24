import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/tenant";
import { sendUpgradeApprovedEmail } from "@/lib/mailer";

const reviewSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reviewNote: z.string().trim().max(300).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review action." }, { status: 400 });
    }

    const record = await prisma.subscriptionRecord.findUnique({
      where: { id },
      include: { church: true },
    });
    if (!record) {
      return NextResponse.json(
        { error: "Subscription request not found." },
        { status: 404 }
      );
    }

    const now = new Date();

    if (parsed.data.action === "REJECT") {
      const updated = await prisma.subscriptionRecord.update({
        where: { id: record.id },
        data: {
          status: "REJECTED",
          reviewNote: parsed.data.reviewNote || "Payment could not be verified.",
          reviewedAt: now,
        },
      });

      await logAudit({
        churchId: record.churchId,
        actorId: user.id,
        action: "UPGRADE_REJECTED",
        entityType: "SubscriptionRecord",
        entityId: record.id,
        details: `Platform Admin rejected ${record.planTier} (${record.billingCycle}) upgrade request: ${updated.reviewNote}`,
      });

      return NextResponse.json({ record: updated });
    }

    // APPROVE & ACTIVATE CHURCH PLAN!
    const durationDays = record.billingCycle === "YEARLY" ? 365 : 30;
    const expiresAt = new Date(now.getTime() + durationDays * 86400000);

    await prisma.subscriptionRecord.updateMany({
      where: {
        churchId: record.churchId,
        status: "ACTIVE",
        id: { not: record.id },
      },
      data: { status: "SUPERSEDED" },
    });

    const [updatedChurch, updatedRecord] = await prisma.$transaction([
      prisma.church.update({
        where: { id: record.churchId },
        data: {
          planTier: record.planTier,
          billingCycle: record.billingCycle,
          planExpiresAt: expiresAt,
          lastReminderStage: null,
          lastReminderSentAt: null,
          ...(record.planTier === "PRO" ? { isVerified: true } : {}),
        },
      }),
      prisma.subscriptionRecord.update({
        where: { id: record.id },
        data: {
          status: "ACTIVE",
          startsAt: now,
          expiresAt,
          reviewedAt: now,
          reviewNote: parsed.data.reviewNote || "Payment verified and plan activated.",
        },
      }),
    ]);

    await logAudit({
      churchId: record.churchId,
      actorId: user.id,
      action: "UPGRADE_APPROVED",
      entityType: "SubscriptionRecord",
      entityId: record.id,
      details: `Platform Admin approved & activated ${record.planTier} (${record.billingCycle}) — PHP ${record.amount.toLocaleString()}`,
    });

    if (record.church.contactEmail) {
      await sendUpgradeApprovedEmail({
        toEmail: record.church.contactEmail,
        churchName: record.church.name,
        slug: record.church.slug,
        planTier: record.planTier,
        billingCycle: record.billingCycle,
        expiresAt,
      }).catch(() => {});
    }

    return NextResponse.json({
      record: updatedRecord,
      church: {
        id: updatedChurch.id,
        planTier: updatedChurch.planTier,
        billingCycle: updatedChurch.billingCycle,
        planExpiresAt: updatedChurch.planExpiresAt,
        isVerified: updatedChurch.isVerified,
      },
    });
  } catch (error) {
    console.error("Super admin subscription review error:", error);
    return NextResponse.json(
      { error: "Failed to review subscription request." },
      { status: 500 }
    );
  }
}

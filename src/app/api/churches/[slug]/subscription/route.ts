import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageChurch,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";
import {
  BASIC_FREE_DAYS,
  BillingCycle,
  computePlanPrice,
  getPlan,
  normalizePlanTier,
  PlanTier,
} from "@/lib/plans";
import { notifySuperAdminUpgradePayment } from "@/lib/mailer";

const checkoutSchema = z.object({
  planTier: z.enum(["BASIC", "ADVANCE", "PRO"]),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  paymentMethod: z.enum(["GCASH", "MAYA", "BANK", "FREE"]).optional(),
  referenceNo: z.string().trim().max(100).optional(),
  proofUrl: z.string().trim().max(350000).nullable().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const [memberCount, lifeGroupCount, channelCount, history, platformSettings] =
    await Promise.all([
      prisma.churchMembership.count({ where: { churchId: church.id } }),
      prisma.lifeGroup.count({ where: { churchId: church.id } }),
      prisma.givingChannel.count({ where: { churchId: church.id, isActive: true } }),
      prisma.subscriptionRecord.findMany({
        where: { churchId: church.id },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
      prisma.platformSettings.upsert({
        where: { id: "default" },
        update: {},
        create: { id: "default" },
      }),
    ]);

  const planTier = normalizePlanTier(church.planTier);
  const plan = getPlan(planTier);

  return NextResponse.json({
    planTier,
    billingCycle: church.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY",
    planExpiresAt: church.planExpiresAt,
    plan,
    usage: {
      members: memberCount,
      lifeGroups: lifeGroupCount,
      givingChannels: channelCount,
    },
    history,
    platformSettings,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await getChurchMembership(church.id, user.id);
    if (!canManageChurch(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor / Owner or Church Admin can manage the church plan." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid subscription input." },
        { status: 400 }
      );
    }

    const platformSettings = await prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });

    const targetTier: PlanTier = parsed.data.planTier;
    const targetCycle: BillingCycle =
      targetTier === "BASIC" ? "MONTHLY" : parsed.data.billingCycle;
    const pricing = computePlanPrice(targetTier, targetCycle, platformSettings);

    // Switching to BASIC (Free Limited Starter) is instant with zero payment
    if (targetTier === "BASIC") {
      await prisma.subscriptionRecord.updateMany({
        where: { churchId: church.id, status: "ACTIVE" },
        data: { status: "SUPERSEDED" },
      });

      const basicDays = (platformSettings.basicFreeMonths || 6) * 30;
      const basicExpiresAt = new Date(
        church.createdAt.getTime() + basicDays * 86400000
      );

      const [updatedChurch, record] = await prisma.$transaction([
        prisma.church.update({
          where: { id: church.id },
          data: {
            planTier: "BASIC",
            billingCycle: "MONTHLY",
            planExpiresAt: basicExpiresAt,
          },
        }),
        prisma.subscriptionRecord.create({
          data: {
            churchId: church.id,
            planTier: "BASIC",
            billingCycle: "MONTHLY",
            amount: 0,
            discountPercent: 0,
            status: "ACTIVE",
            paymentMethod: "FREE",
            referenceNo: "BASIC-6MO-FREE",
            submittedByName: user.fullName,
            expiresAt: basicExpiresAt,
          },
        }),
      ]);

      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "PLAN_CHANGED_BASIC",
        entityType: "Church",
        entityId: church.id,
        details: "Switched church workspace to Basic (Free)",
      });

      return NextResponse.json({
        mode: "ACTIVATED",
        church: {
          planTier: updatedChurch.planTier,
          billingCycle: updatedChurch.billingCycle,
          planExpiresAt: updatedChurch.planExpiresAt,
          isVerified: updatedChurch.isVerified,
        },
        record,
        pricing,
      });
    }

    // Paid Upgrade (ADVANCE or PRO): require payment reference -> PENDING Super Admin Approval
    if (!parsed.data.referenceNo || parsed.data.referenceNo.trim().length < 4) {
      return NextResponse.json(
        { error: "Please enter your GCash, Maya, or Bank payment reference number." },
        { status: 400 }
      );
    }

    const method = parsed.data.paymentMethod || "GCASH";

    const record = await prisma.subscriptionRecord.create({
      data: {
        churchId: church.id,
        planTier: targetTier,
        billingCycle: targetCycle,
        amount: pricing.amount,
        discountPercent: pricing.discountPercent,
        status: "PENDING",
        paymentMethod: method,
        referenceNo: parsed.data.referenceNo.trim(),
        proofUrl: parsed.data.proofUrl || null,
        submittedByName: user.fullName,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "UPGRADE_REQUESTED",
      entityType: "SubscriptionRecord",
      entityId: record.id,
      details: `Submitted ${targetTier} (${targetCycle}${
        pricing.discountPercent > 0 ? ", 30% OFF" : ""
      }) upgrade payment via ${method} — Ref: ${record.referenceNo} (PHP ${pricing.amount.toLocaleString()})`,
    });

    await notifySuperAdminUpgradePayment({
      churchName: church.name,
      slug: church.slug,
      planTier: targetTier,
      billingCycle: targetCycle,
      amount: pricing.amount,
      paymentMethod: method,
      referenceNo: record.referenceNo || "",
      submittedByName: user.fullName,
    }).catch(() => {});

    return NextResponse.json(
      {
        mode: "PENDING_APPROVAL",
        church: {
          planTier: church.planTier,
          billingCycle: church.billingCycle,
          planExpiresAt: church.planExpiresAt,
          isVerified: church.isVerified,
        },
        record,
        pricing,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Subscription checkout error:", error);
    return NextResponse.json(
      { error: "Failed to submit subscription request." },
      { status: 500 }
    );
  }
}

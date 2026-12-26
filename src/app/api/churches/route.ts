import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  generateMemberQrToken,
  logAudit,
  slugifyChurchName,
} from "@/lib/tenant";
import { BASIC_FREE_DAYS, computePlanPrice } from "@/lib/plans";
import {
  notifySuperAdminNewChurch,
  notifySuperAdminUpgradePayment,
  sendChurchWelcomeEmail,
} from "@/lib/mailer";

const createChurchSchema = z.object({
  name: z.string().trim().min(3, "Church name must be at least 3 characters").max(120),
  slug: z.string().trim().optional(),
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  city: z.string().trim().max(80).optional(),
  address: z.string().trim().max(240).optional(),
  serviceSchedule: z.string().trim().max(200).optional(),
  logoUrl: z.string().trim().max(260000).nullable().optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Valid hex color required")
    .default("#e5b454"),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Valid hex color required")
    .default("#10b981"),
  planTier: z.enum(["BASIC", "ADVANCE", "PRO"]).default("BASIC"),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  subscriptionPayment: z
    .object({
      paymentMethod: z.enum(["GCASH", "MAYA", "BANK"]).default("GCASH"),
      referenceNo: z.string().trim().min(4, "Payment reference number is required").max(100),
      proofUrl: z.string().trim().max(350000).nullable().optional(),
    })
    .optional(),
  initialChannel: z
    .object({
      provider: z.enum(["GCASH", "MAYA", "QRPH", "BANK", "PAYMONGO"]),
      label: z.string().trim().min(2).max(80),
      accountName: z.string().trim().min(2).max(120),
      accountNumber: z.string().trim().min(4).max(60),
      instructions: z.string().trim().max(300).optional(),
    })
    .optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() || "";

  const churches = await prisma.church.findMany({
    where: query
      ? {
          OR: [
            { name: { contains: query } },
            { city: { contains: query } },
            { slug: { contains: query } },
          ],
        }
      : undefined,
    include: {
      _count: {
        select: { memberships: true },
      },
    },
    orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ churches });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first to create your church workspace." },
        { status: 401 }
      );
    }
    if (!user.isPlatformAdmin && user.accountStatus === "RESTRICTED") {
      return NextResponse.json(
        {
          error:
            user.statusReason ||
            "Your account is currently restricted by the Platform Administrator and cannot create a church workspace.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createChurchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid church details" },
        { status: 400 }
      );
    }

    const rawSlug = parsed.data.slug
      ? slugifyChurchName(parsed.data.slug)
      : slugifyChurchName(parsed.data.name);

    if (!rawSlug || rawSlug.length < 3) {
      return NextResponse.json(
        { error: "Please provide a valid church link slug (at least 3 letters)." },
        { status: 400 }
      );
    }

    const existingSlug = await prisma.church.findUnique({
      where: { slug: rawSlug },
    });

    if (existingSlug) {
      return NextResponse.json(
        { error: `The church URL "/c/${rawSlug}" is already taken. Try another slug.` },
        { status: 409 }
      );
    }

    const platformSettings = await prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });

    // If launching with paid Advance or Pro, require payment reference -> PENDING Super Admin Approval
    const wantsPaidPlan =
      parsed.data.planTier === "ADVANCE" || parsed.data.planTier === "PRO";
    if (
      wantsPaidPlan &&
      (!parsed.data.subscriptionPayment ||
        parsed.data.subscriptionPayment.referenceNo.trim().length < 4)
    ) {
      return NextResponse.json(
        {
          error: `To request the ${parsed.data.planTier} Plan, please send payment to ChurchOne and enter your payment reference number (or select Basic Free to start with ₱0).`,
        },
        { status: 400 }
      );
    }

    const basicFreeDays =
      (platformSettings.basicFreeMonths || 6) * 30 || BASIC_FREE_DAYS;

    const church = await prisma.church.create({
      data: {
        name: parsed.data.name,
        slug: rawSlug,
        tagline: parsed.data.tagline || null,
        description: parsed.data.description || null,
        city: parsed.data.city || null,
        address: parsed.data.address || null,
        serviceSchedule: parsed.data.serviceSchedule || "Sundays 9:00 AM",
        logoUrl: parsed.data.logoUrl || null,
        primaryColor: parsed.data.primaryColor,
        accentColor: parsed.data.accentColor,
        // All newly created churches launch instantly on Basic (Free trial configured by Super Admin);
        // paid Advance & Pro upgrades activate upon verification.
        planTier: "BASIC",
        billingCycle: "MONTHLY",
        planExpiresAt: new Date(Date.now() + basicFreeDays * 86400000),
        isVerified: false,
        contactEmail: user.email,
        memberships: {
          create: {
            userId: user.id,
            role: "OWNER",
            memberStatus: "ACTIVE",
            qrToken: generateMemberQrToken(rawSlug),
          },
        },
        givingFunds: {
          create: [
            { name: "Tithes", description: "Regular faithful tithes." },
            { name: "Offerings", description: "Sunday worship offerings." },
          ],
        },
        lifeGroups: {
          create: [
            {
              name: "Life Group 1",
              category: "LIFE_GROUP",
              color: "#e5b454",
              leaderName: user.fullName,
              schedule: "Wednesdays 7:00 PM",
            },
            {
              name: "Youth Group",
              category: "YOUTH",
              color: "#f43f5e",
              leaderName: user.fullName,
              schedule: "Fridays 6:00 PM",
            },
          ],
        },
        announcements: {
          create: {
            authorId: user.id,
            title: `Welcome to ${parsed.data.name}!`,
            content:
              "We are glad to have you in our official digital church home. Stay updated with weekly announcements, share prayer requests, and give directly to our church account.",
            category: "GENERAL",
            isPinned: true,
          },
        },
        ...(parsed.data.initialChannel
          ? {
              givingChannels: {
                create: {
                  provider: parsed.data.initialChannel.provider,
                  label: parsed.data.initialChannel.label,
                  accountName: parsed.data.initialChannel.accountName,
                  accountNumber: parsed.data.initialChannel.accountNumber,
                  instructions:
                    parsed.data.initialChannel.instructions ||
                    "Transfers go directly to our church's official account.",
                },
              },
            }
          : {}),
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "CHURCH_CREATED",
      entityType: "Church",
      entityId: church.id,
      details: `Created church workspace "${church.name}" (/c/${church.slug})`,
    });

    // If creator requested Advance or Pro with payment proof, create PENDING Super Admin Approval record!
    let pendingSubscription = null;
    if (wantsPaidPlan && parsed.data.subscriptionPayment) {
      const targetCycle = parsed.data.billingCycle;
      const pricing = computePlanPrice(
        parsed.data.planTier,
        targetCycle,
        platformSettings
      );
      pendingSubscription = await prisma.subscriptionRecord.create({
        data: {
          churchId: church.id,
          planTier: parsed.data.planTier,
          billingCycle: targetCycle,
          amount: pricing.amount,
          discountPercent: pricing.discountPercent,
          status: "PENDING",
          paymentMethod: parsed.data.subscriptionPayment.paymentMethod,
          referenceNo: parsed.data.subscriptionPayment.referenceNo.trim(),
          proofUrl: parsed.data.subscriptionPayment.proofUrl || null,
          submittedByName: user.fullName,
        },
      });

      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "UPGRADE_REQUESTED",
        entityType: "SubscriptionRecord",
        entityId: pendingSubscription.id,
        details: `Submitted ${parsed.data.planTier} (${targetCycle}) payment on signup via ${pendingSubscription.paymentMethod} — Ref: ${pendingSubscription.referenceNo} (PHP ${pricing.amount.toLocaleString()})`,
      });
    }

    await Promise.allSettled([
      notifySuperAdminNewChurch({
        churchName: church.name,
        slug: church.slug,
        city: church.city,
        creatorName: user.fullName,
        creatorEmail: user.email,
      }),
      sendChurchWelcomeEmail({
        toEmail: user.email,
        fullName: user.fullName,
        churchName: church.name,
        slug: church.slug,
      }),
      ...(pendingSubscription
        ? [
            notifySuperAdminUpgradePayment({
              churchName: church.name,
              slug: church.slug,
              planTier: pendingSubscription.planTier,
              billingCycle: pendingSubscription.billingCycle,
              amount: pendingSubscription.amount,
              paymentMethod: pendingSubscription.paymentMethod,
              referenceNo: pendingSubscription.referenceNo || "",
              submittedByName: user.fullName,
            }),
          ]
        : []),
    ]);

    return NextResponse.json(
      { church, pendingSubscription },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create church error:", error);
    return NextResponse.json(
      { error: "Failed to create church workspace." },
      { status: 500 }
    );
  }
}

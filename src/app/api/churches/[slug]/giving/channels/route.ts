import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageFinance,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";
import { getPlan } from "@/lib/plans";

const channelSchema = z.object({
  provider: z.enum(["GCASH", "MAYA", "QRPH", "BANK", "PAYMONGO"]),
  label: z.string().trim().min(2, "Channel label is required").max(80),
  accountName: z.string().trim().min(2, "Account name is required").max(120),
  accountNumber: z.string().trim().min(4, "Account number is required").max(60),
  instructions: z.string().trim().max(400).optional(),
  qrImageUrl: z.string().trim().max(300000).optional().nullable(),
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

  const channels = await prisma.givingChannel.findMany({
    where: { churchId: church.id, isActive: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ channels });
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
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Church Owner (Pastor) or Treasurer can manage giving accounts." },
        { status: 403 }
      );
    }

    const plan = getPlan(church.planTier);
    if (plan.limits.maxGivingChannels !== null) {
      const activeChannels = await prisma.givingChannel.count({
        where: { churchId: church.id, isActive: true },
      });
      if (activeChannels >= plan.limits.maxGivingChannels) {
        return NextResponse.json(
          {
            error: `Basic plan supports ${plan.limits.maxGivingChannels} direct giving account. Upgrade to Advance or Pro for unlimited GCash, Maya & Bank accounts.`,
            upgradeRequired: true,
          },
          { status: 402 }
        );
      }
    }

    const body = await request.json();
    const parsed = channelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid giving channel" },
        { status: 400 }
      );
    }

    const channel = await prisma.givingChannel.create({
      data: {
        churchId: church.id,
        provider: parsed.data.provider,
        label: parsed.data.label,
        accountName: parsed.data.accountName,
        accountNumber: parsed.data.accountNumber,
        instructions: parsed.data.instructions || null,
        qrImageUrl: parsed.data.qrImageUrl || null,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "GIVING_CHANNEL_ADDED",
      entityType: "GivingChannel",
      entityId: channel.id,
      details: `Added direct giving account: ${channel.provider} - ${channel.label} (${channel.accountName})`,
    });

    return NextResponse.json({ channel }, { status: 201 });
  } catch (error) {
    console.error("Add giving channel error:", error);
    return NextResponse.json(
      { error: "Failed to add giving channel." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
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
  if (!canManageFinance(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing channel id" }, { status: 400 });
  }

  await prisma.givingChannel.updateMany({
    where: { id, churchId: church.id },
    data: { isActive: false },
  });

  await logAudit({
    churchId: church.id,
    actorId: user.id,
    action: "GIVING_CHANNEL_REMOVED",
    entityType: "GivingChannel",
    entityId: id,
    details: `Deactivated giving channel ${id}`,
  });

  return NextResponse.json({ ok: true });
}

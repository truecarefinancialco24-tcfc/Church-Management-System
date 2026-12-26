import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageFinance,
  generateReceiptNumber,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";

const donationSchema = z.object({
  fundId: z.string().min(1, "Please select a giving fund"),
  channelId: z.string().trim().optional(),
  donorName: z.string().trim().min(2, "Donor or offering name is required").max(120),
  amount: z.number().positive("Amount must be greater than zero"),
  referenceNo: z.string().trim().max(100).optional(),
  proofUrl: z.string().trim().max(350000).optional().nullable(),
  notes: z.string().trim().max(300).optional(),
  // Finance Team / Pastor recording personal cash/envelope offering directly
  isInPersonCash: z.boolean().optional(),
  receivedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date")
    .optional(),
});

const editDonationSchema = z.object({
  donationId: z.string().min(1),
  fundId: z.string().min(1).optional(),
  channelId: z.string().min(1).optional(),
  donorName: z.string().trim().min(2).max(120).optional(),
  amount: z.number().positive("Amount must be greater than zero").optional(),
  referenceNo: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  receivedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date")
    .optional(),
});

async function getOrCreateCashChannel(churchId: string) {
  const existing = await prisma.givingChannel.findFirst({
    where: {
      churchId,
      OR: [{ provider: "CASH" }, { label: { contains: "Cash" } }],
    },
  });
  if (existing) return existing;

  return prisma.givingChannel.create({
    data: {
      churchId,
      provider: "CASH",
      label: "Cash / In-Person Offering",
      accountName: "Church Offering Basket / Envelope",
      accountNumber: "IN-PERSON",
      instructions: "Personal cash tithes and offerings received during church service.",
      isActive: true,
    },
  });
}

export async function GET(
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
    return NextResponse.json({ donations: [], summary: null });
  }

  const membership = await getChurchMembership(church.id, user.id);
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");

  const isFinanceManager = canManageFinance(membership?.role);
  const showAllChurch = scope === "all" && isFinanceManager;

  if (!showAllChurch && !membership) {
    return NextResponse.json({ donations: [], summary: null });
  }

  const donations = await prisma.donation.findMany({
    where: showAllChurch
      ? { churchId: church.id }
      : { churchId: church.id, membershipId: membership!.id },
    include: {
      fund: { select: { id: true, name: true } },
      channel: { select: { id: true, label: true, provider: true } },
      verifiedBy: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const verifiedTotal = donations
    .filter((d) => d.status === "VERIFIED")
    .reduce((acc, d) => acc + d.amount, 0);
  const pendingTotal = donations
    .filter((d) => d.status === "PENDING")
    .reduce((acc, d) => acc + d.amount, 0);
  const pendingCount = donations.filter((d) => d.status === "PENDING").length;

  return NextResponse.json({
    donations,
    canManageFinance: isFinanceManager,
    summary: {
      verifiedTotal,
      pendingTotal,
      pendingCount,
      totalCount: donations.length,
    },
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
    const membership = user ? await getChurchMembership(church.id, user.id) : null;
    const isFinance = canManageFinance(membership?.role);

    const body = await request.json();
    const parsed = donationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid giving record" },
        { status: 400 }
      );
    }

    const fund = await prisma.givingFund.findFirst({
      where: { id: parsed.data.fundId, churchId: church.id, isActive: true },
    });
    if (!fund) {
      return NextResponse.json(
        { error: "Selected giving fund does not belong to this church." },
        { status: 400 }
      );
    }

    let channel = null;
    if (
      parsed.data.channelId &&
      parsed.data.channelId !== "__CASH__"
    ) {
      channel = await prisma.givingChannel.findFirst({
        where: { id: parsed.data.channelId, churchId: church.id, isActive: true },
      });
    } else if (parsed.data.isInPersonCash && isFinance) {
      channel = await getOrCreateCashChannel(church.id);
    }

    if (!channel) {
      return NextResponse.json(
        { error: "Please select a valid giving account or Cash / In-Person." },
        { status: 400 }
      );
    }

    // Finance Team recording in-person/personal offerings marks them VERIFIED immediately with chosen receivedDate
    const autoVerify = Boolean(parsed.data.isInPersonCash && isFinance);
    const createdAtDate = parsed.data.receivedDate
      ? new Date(`${parsed.data.receivedDate}T12:00:00Z`)
      : new Date();
    const receiptNo = autoVerify ? generateReceiptNumber(church.slug) : null;

    const donation = await prisma.donation.create({
      data: {
        churchId: church.id,
        membershipId: autoVerify ? null : (membership?.id ?? null),
        fundId: fund.id,
        channelId: channel.id,
        donorName: parsed.data.donorName,
        amount: parsed.data.amount,
        referenceNo:
          parsed.data.referenceNo ||
          (autoVerify ? "PERSONAL-CASH" : null),
        proofUrl: parsed.data.proofUrl || null,
        notes: parsed.data.notes || null,
        status: autoVerify ? "VERIFIED" : "PENDING",
        receiptNo,
        verifiedById: autoVerify && user ? user.id : null,
        verifiedAt: autoVerify ? new Date() : null,
        createdAt: createdAtDate,
      },
      include: {
        fund: { select: { id: true, name: true } },
        channel: { select: { id: true, label: true, provider: true } },
      },
    });

    if (autoVerify && user) {
      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "DONATION_CASH_RECORDED",
        entityType: "Donation",
        entityId: donation.id,
        details: `Recorded personal/cash ${fund.name}: PHP ${donation.amount} from ${donation.donorName} (${createdAtDate.toISOString().slice(0, 10)})`,
      });
    }

    return NextResponse.json({ donation }, { status: 201 });
  } catch (error) {
    console.error("Create donation error:", error);
    return NextResponse.json(
      { error: "Failed to log giving record." },
      { status: 500 }
    );
  }
}

export async function PATCH(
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getChurchMembership(church.id, user.id);
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor or Finance Team can edit giving records." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = editDonationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid edit data." },
        { status: 400 }
      );
    }

    const existing = await prisma.donation.findFirst({
      where: { id: parsed.data.donationId, churchId: church.id },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Giving record not found." },
        { status: 404 }
      );
    }

    let nextChannelId: string | undefined;
    if (parsed.data.channelId === "__CASH__") {
      const cashCh = await getOrCreateCashChannel(church.id);
      nextChannelId = cashCh.id;
    } else if (parsed.data.channelId) {
      const ch = await prisma.givingChannel.findFirst({
        where: { id: parsed.data.channelId, churchId: church.id },
        select: { id: true },
      });
      if (ch) nextChannelId = ch.id;
    }

    let nextFundId: string | undefined;
    if (parsed.data.fundId) {
      const fn = await prisma.givingFund.findFirst({
        where: { id: parsed.data.fundId, churchId: church.id },
        select: { id: true },
      });
      if (fn) nextFundId = fn.id;
    }

    const updated = await prisma.donation.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.donorName !== undefined
          ? { donorName: parsed.data.donorName }
          : {}),
        ...(parsed.data.amount !== undefined
          ? { amount: parsed.data.amount }
          : {}),
        ...(nextFundId ? { fundId: nextFundId } : {}),
        ...(nextChannelId ? { channelId: nextChannelId } : {}),
        ...(parsed.data.referenceNo !== undefined
          ? { referenceNo: parsed.data.referenceNo || null }
          : {}),
        ...(parsed.data.notes !== undefined
          ? { notes: parsed.data.notes || null }
          : {}),
        ...(parsed.data.receivedDate
          ? { createdAt: new Date(`${parsed.data.receivedDate}T12:00:00Z`) }
          : {}),
      },
      include: {
        fund: { select: { id: true, name: true } },
        channel: { select: { id: true, label: true, provider: true } },
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "DONATION_EDITED",
      entityType: "Donation",
      entityId: updated.id,
      details: `Edited giving record: ${updated.donorName} — PHP ${updated.amount} (${updated.createdAt.toISOString().slice(0, 10)})`,
    });

    return NextResponse.json({ donation: updated });
  } catch (error) {
    console.error("Edit donation error:", error);
    return NextResponse.json(
      { error: "Failed to update giving record." },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getChurchMembership(church.id, user.id);
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor or Finance Team can delete giving records." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const donationId = searchParams.get("donationId");
    if (!donationId) {
      return NextResponse.json({ error: "Missing donationId" }, { status: 400 });
    }

    const existing = await prisma.donation.findFirst({
      where: { id: donationId, churchId: church.id },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Giving record not found." },
        { status: 404 }
      );
    }

    await prisma.donation.delete({ where: { id: existing.id } });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "DONATION_DELETED",
      entityType: "Donation",
      entityId: existing.id,
      details: `Deleted giving record: ${existing.donorName} — PHP ${existing.amount}`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete donation error:", error);
    return NextResponse.json(
      { error: "Failed to delete giving record." },
      { status: 500 }
    );
  }
}

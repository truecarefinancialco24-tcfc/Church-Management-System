import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageFinance,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const donationSchema = z.object({
  fundId: z.string().min(1, "Please select a giving fund"),
  channelId: z.string().min(1, "Please select the account you sent to"),
  donorName: z.string().trim().min(2, "Donor name is required").max(120),
  amount: z.number().positive("Amount must be greater than zero"),
  referenceNo: z.string().trim().max(100).optional(),
  proofUrl: z.string().trim().max(350000).optional().nullable(),
  notes: z.string().trim().max(300).optional(),
});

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

    const body = await request.json();
    const parsed = donationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid giving record" },
        { status: 400 }
      );
    }

    // Ensure fund and channel strictly belong to THIS church (multi-tenant isolation)
    const [fund, channel] = await Promise.all([
      prisma.givingFund.findFirst({
        where: { id: parsed.data.fundId, churchId: church.id, isActive: true },
      }),
      prisma.givingChannel.findFirst({
        where: { id: parsed.data.channelId, churchId: church.id, isActive: true },
      }),
    ]);

    if (!fund || !channel) {
      return NextResponse.json(
        { error: "Selected fund or giving account does not belong to this church." },
        { status: 400 }
      );
    }

    const donation = await prisma.donation.create({
      data: {
        churchId: church.id,
        membershipId: membership?.id ?? null,
        fundId: fund.id,
        channelId: channel.id,
        donorName: parsed.data.donorName,
        amount: parsed.data.amount,
        referenceNo: parsed.data.referenceNo || null,
        proofUrl: parsed.data.proofUrl || null,
        notes: parsed.data.notes || null,
        status: "PENDING",
      },
      include: {
        fund: { select: { id: true, name: true } },
        channel: { select: { id: true, label: true, provider: true } },
      },
    });

    return NextResponse.json({ donation }, { status: 201 });
  } catch (error) {
    console.error("Create donation error:", error);
    return NextResponse.json(
      { error: "Failed to log giving record." },
      { status: 500 }
    );
  }
}

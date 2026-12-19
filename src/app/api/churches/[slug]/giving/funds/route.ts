import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageFinance,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { getPlan } from "@/lib/plans";

const fundSchema = z.object({
  name: z.string().trim().min(2, "Fund name is required").max(80),
  description: z.string().trim().max(300).optional(),
  goalAmount: z.number().positive().optional().nullable(),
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

  const funds = await prisma.givingFund.findMany({
    where: { churchId: church.id, isActive: true },
    orderBy: { createdAt: "asc" },
  });

  // Calculate verified total raised per fund
  const totals = await prisma.donation.groupBy({
    by: ["fundId"],
    where: { churchId: church.id, status: "VERIFIED" },
    _sum: { amount: true },
  });

  const totalMap = new Map(totals.map((t) => [t.fundId, t._sum.amount ?? 0]));

  return NextResponse.json({
    funds: funds.map((f) => ({
      ...f,
      raisedAmount: totalMap.get(f.id) ?? 0,
    })),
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
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Church Owner or Treasurer can manage giving funds." },
        { status: 403 }
      );
    }

    const plan = getPlan(church.planTier);
    if (plan.limits.maxGivingFunds !== null) {
      const fundCount = await prisma.givingFund.count({
        where: { churchId: church.id, isActive: true },
      });
      if (fundCount >= plan.limits.maxGivingFunds) {
        return NextResponse.json(
          {
            error: `Basic plan is limited to ${plan.limits.maxGivingFunds} giving funds. Upgrade to Advance (₱199/mo) or Pro (₱499/mo) for unlimited funds.`,
            upgradeRequired: true,
          },
          { status: 402 }
        );
      }
    }

    const body = await request.json();
    const parsed = fundSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid fund" },
        { status: 400 }
      );
    }

    const fund = await prisma.givingFund.create({
      data: {
        churchId: church.id,
        name: parsed.data.name,
        description: parsed.data.description || null,
        goalAmount: parsed.data.goalAmount ?? null,
      },
    });

    return NextResponse.json({ fund }, { status: 201 });
  } catch (error) {
    console.error("Create fund error:", error);
    return NextResponse.json({ error: "Failed to create fund." }, { status: 500 });
  }
}

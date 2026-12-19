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

const verifySchema = z.object({
  status: z.enum(["VERIFIED", "REJECTED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string; donationId: string }> }
) {
  try {
    const { slug, donationId } = await context.params;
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
        { error: "Only the Church Owner or Treasurer can verify donations." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const existing = await prisma.donation.findFirst({
      where: { id: donationId, churchId: church.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Donation record not found." }, { status: 404 });
    }

    const receiptNo =
      parsed.data.status === "VERIFIED"
        ? existing.receiptNo || generateReceiptNumber(church.slug)
        : null;

    const updated = await prisma.donation.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.status,
        receiptNo,
        verifiedById: user.id,
        verifiedAt: new Date(),
      },
      include: {
        fund: { select: { id: true, name: true } },
        channel: { select: { id: true, label: true, provider: true } },
        verifiedBy: { select: { id: true, fullName: true } },
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: `DONATION_${parsed.data.status}`,
      entityType: "Donation",
      entityId: updated.id,
      details: `${parsed.data.status} PHP ${updated.amount} from ${updated.donorName} ${receiptNo ? `(Receipt ${receiptNo})` : ""}`,
    });

    return NextResponse.json({ donation: updated });
  } catch (error) {
    console.error("Verify donation error:", error);
    return NextResponse.json(
      { error: "Failed to update donation status." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const updateSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(80).optional(),
  gcashName: z.string().trim().max(120).optional(),
  gcashNumber: z.string().trim().max(60).optional(),
  mayaName: z.string().trim().max(120).optional(),
  mayaNumber: z.string().trim().max(60).optional(),
  bankName: z.string().trim().max(80).optional(),
  bankAccountName: z.string().trim().max(120).optional(),
  bankAccountNumber: z.string().trim().max(60).optional(),
  paymentInstructions: z.string().trim().max(500).optional(),
  basicFreeMonths: z.coerce.number().int().min(1).max(24).optional(),
  advanceMonthlyPrice: z.coerce.number().int().min(0).max(50000).optional(),
  proMonthlyPrice: z.coerce.number().int().min(0).max(100000).optional(),
  yearlyDiscountPercent: z.coerce.number().int().min(0).max(80).optional(),
  requireUserApproval: z.boolean().optional(),
});

export async function GET() {
  const settings = await prisma.platformSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        { status: 400 }
      );
    }

    const isEditingPaymentAccounts =
      parsed.data.gcashNumber !== undefined ||
      parsed.data.mayaNumber !== undefined ||
      parsed.data.bankAccountNumber !== undefined;

    if (isEditingPaymentAccounts) {
      const hasAtLeastOneAccount =
        Boolean(parsed.data.gcashNumber?.trim()) ||
        Boolean(parsed.data.mayaNumber?.trim()) ||
        Boolean(parsed.data.bankAccountNumber?.trim());

      if (!hasAtLeastOneAccount) {
        return NextResponse.json(
          {
            error:
              "Please enter at least one active receiving account (GCash, Maya, or Bank).",
          },
          { status: 400 }
        );
      }
    }

    const settings = await prisma.platformSettings.upsert({
      where: { id: "default" },
      update: parsed.data,
      create: { id: "default", ...parsed.data },
    });

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Platform settings update error:", error);
    return NextResponse.json(
      { error: "Failed to save platform payment settings." },
      { status: 500 }
    );
  }
}

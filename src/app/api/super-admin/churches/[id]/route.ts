import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/tenant";
import { parseCustomModules, serializeCustomModules } from "@/lib/custom-modules";

const adminChurchPatchSchema = z.object({
  isVerified: z.boolean().optional(),
  planTier: z.enum(["BASIC", "ADVANCE", "PRO"]).optional(),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).optional(),
  customModules: z
    .object({
      sermonsHub: z.boolean().optional(),
      pastoralBooking: z.boolean().optional(),
      privateDirectory: z.boolean().optional(),
    })
    .optional(),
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
    const parsed = adminChurchPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
    }

    const church = await prisma.church.findUnique({ where: { id } });
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const nextTier = parsed.data.planTier ?? church.planTier;
    const nextCycle =
      nextTier === "BASIC"
        ? "MONTHLY"
        : parsed.data.billingCycle ?? church.billingCycle;

    const nextModules = parsed.data.customModules
      ? serializeCustomModules({
          ...parseCustomModules(church.customModules),
          ...parsed.data.customModules,
        })
      : undefined;

    const updated = await prisma.church.update({
      where: { id: church.id },
      data: {
        ...(parsed.data.isVerified !== undefined
          ? { isVerified: parsed.data.isVerified }
          : {}),
        ...(nextModules !== undefined ? { customModules: nextModules } : {}),
        ...(parsed.data.planTier !== undefined
          ? {
              planTier: nextTier,
              billingCycle: nextCycle,
              lastReminderStage: null,
              lastReminderSentAt: null,
              planExpiresAt:
                nextTier === "BASIC"
                  ? new Date(Date.now() + 180 * 86400000)
                  : new Date(
                      Date.now() + (nextCycle === "YEARLY" ? 365 : 30) * 86400000
                    ),
            }
          : {}),
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "PLATFORM_ADMIN_UPDATED_CHURCH",
      entityType: "Church",
      entityId: church.id,
      details: `Super Admin updated church (Verified: ${updated.isVerified}, Plan: ${updated.planTier}/${updated.billingCycle}, Add-Ons: ${updated.customModules})`,
    });

    return NextResponse.json({ church: updated });
  } catch (error) {
    console.error("Super admin church patch error:", error);
    return NextResponse.json(
      { error: "Failed to update church." },
      { status: 500 }
    );
  }
}

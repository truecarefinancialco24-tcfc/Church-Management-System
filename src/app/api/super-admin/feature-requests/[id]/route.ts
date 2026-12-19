import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/tenant";

const updateReqSchema = z.object({
  status: z.enum(["NEW", "REVIEWING", "IN_PROGRESS", "DELIVERED", "DECLINED"]),
  adminReply: z.string().trim().max(800).optional(),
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
    const parsed = updateReqSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request update" }, { status: 400 });
    }

    const existing = await prisma.featureRequest.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Feature request not found." }, { status: 404 });
    }

    const updated = await prisma.featureRequest.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.adminReply !== undefined
          ? { adminReply: parsed.data.adminReply || null }
          : {}),
      },
    });

    await logAudit({
      churchId: existing.churchId,
      actorId: user.id,
      action: "CUSTOM_FEATURE_UPDATED",
      entityType: "FeatureRequest",
      entityId: updated.id,
      details: `Super Admin marked "${updated.title}" as ${updated.status}`,
    });

    return NextResponse.json({ request: updated });
  } catch (error) {
    console.error("Super admin feature request patch error:", error);
    return NextResponse.json(
      { error: "Failed to update feature request." },
      { status: 500 }
    );
  }
}

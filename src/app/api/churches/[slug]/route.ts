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

const updateChurchSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  tagline: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  vision: z.string().trim().max(1000).nullable().optional(),
  mission: z.string().trim().max(1000).nullable().optional(),
  churchGoal: z.string().trim().max(1000).nullable().optional(),
  coreValues: z.string().trim().max(1200).nullable().optional(),
  logoUrl: z.string().trim().max(260000).nullable().optional(),
  bannerUrl: z.string().trim().max(380000).nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  address: z.string().trim().max(240).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  serviceSchedule: z.string().trim().max(200).nullable().optional(),
  contactEmail: z.string().trim().email().or(z.literal("")).nullable().optional(),
  contactPhone: z.string().trim().max(40).nullable().optional(),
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

  const user = await getCurrentUser();
  const membership = user ? await getChurchMembership(church.id, user.id) : null;

  const memberCount = await prisma.churchMembership.count({
    where: { churchId: church.id },
  });

  return NextResponse.json({
    church,
    membership,
    memberCount,
  });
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
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await getChurchMembership(church.id, user.id);
    if (membership?.role !== "OWNER") {
      return NextResponse.json(
        {
          error:
            "Only the Senior Pastor (Church Owner) can edit Church Settings & Branding.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateChurchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        { status: 400 }
      );
    }

    const updated = await prisma.church.update({
      where: { id: church.id },
      data: {
        ...parsed.data,
        contactEmail: parsed.data.contactEmail === "" ? null : parsed.data.contactEmail,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "CHURCH_SETTINGS_UPDATED",
      entityType: "Church",
      entityId: church.id,
      details: `Updated church profile & branding settings`,
    });

    return NextResponse.json({ church: updated });
  } catch (error) {
    console.error("Update church error:", error);
    return NextResponse.json(
      { error: "Failed to update church settings." },
      { status: 500 }
    );
  }
}

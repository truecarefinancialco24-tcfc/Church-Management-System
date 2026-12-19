import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";
import { notifySuperAdminFeatureRequest } from "@/lib/mailer";

const createRequestSchema = z.object({
  title: z.string().trim().min(4, "Please enter a short feature title").max(140),
  description: z
    .string()
    .trim()
    .min(10, "Please describe what custom feature your church needs")
    .max(2000),
  category: z
    .enum(["CUSTOM_FEATURE", "INTEGRATION", "BRANDING", "IMPROVEMENT"])
    .default("CUSTOM_FEATURE"),
  priority: z.enum(["NORMAL", "URGENT"]).default("NORMAL"),
  budgetNote: z.string().trim().max(160).optional(),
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
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const membership = await getChurchMembership(church.id, user.id);
  if (!canAccessAdmin(membership?.role)) {
    return NextResponse.json({ requests: [] });
  }

  const requests = await prisma.featureRequest.findMany({
    where: { churchId: church.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ requests });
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
    if (!canAccessAdmin(membership?.role)) {
      return NextResponse.json(
        { error: "Only Pastors, Church Admins, or Leaders can submit custom feature requests." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid feature request" },
        { status: 400 }
      );
    }

    const created = await prisma.featureRequest.create({
      data: {
        churchId: church.id,
        submittedByName: user.fullName,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        priority: parsed.data.priority,
        budgetNote: parsed.data.budgetNote || null,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "CUSTOM_FEATURE_REQUESTED",
      entityType: "FeatureRequest",
      entityId: created.id,
      details: `Submitted custom feature request: "${created.title}" (${created.category})`,
    });

    await notifySuperAdminFeatureRequest({
      churchName: church.name,
      slug: church.slug,
      title: created.title,
      category: created.category,
      priority: created.priority,
      description: created.description,
      submittedByName: user.fullName,
    }).catch(() => {});

    return NextResponse.json({ request: created }, { status: 201 });
  } catch (error) {
    console.error("Create feature request error:", error);
    return NextResponse.json(
      { error: "Failed to submit custom feature request." },
      { status: 500 }
    );
  }
}

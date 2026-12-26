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

const issueWarningSchema = z.object({
  membershipId: z.string().min(1),
  category: z
    .enum(["PROFANITY", "INAPPROPRIATE_MEDIA", "CONDUCT", "SPAM", "OTHER"])
    .default("CONDUCT"),
  reason: z.string().trim().min(5, "Please describe the warning reason").max(500),
});

const ackWarningSchema = z.object({
  warningId: z.string().min(1),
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
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const isLeader = canAccessAdmin(membership.role);
  const warnings = await prisma.memberWarning.findMany({
    where: isLeader
      ? { churchId: church.id }
      : { churchId: church.id, membershipId: membership.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ warnings });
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const actor = await getChurchMembership(church.id, user.id);
    if (!canAccessAdmin(actor?.role)) {
      return NextResponse.json(
        { error: "Only Pastors and Church Admins can issue pastoral warnings." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = issueWarningSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid warning details" },
        { status: 400 }
      );
    }

    const target = await prisma.churchMembership.findFirst({
      where: { id: parsed.data.membershipId, churchId: church.id },
      include: { user: { select: { fullName: true } } },
    });
    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }
    if (target.role === "OWNER") {
      return NextResponse.json(
        { error: "Cannot issue a warning to the Senior Pastor / Owner." },
        { status: 400 }
      );
    }

    const warning = await prisma.memberWarning.create({
      data: {
        churchId: church.id,
        membershipId: target.id,
        issuedByName: user.fullName,
        source: "PASTOR",
        category: parsed.data.category,
        reason: parsed.data.reason,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "MEMBER_WARNING_ISSUED",
      entityType: "MemberWarning",
      entityId: warning.id,
      details: `Issued pastoral warning (${parsed.data.category}) to ${target.user.fullName}: ${parsed.data.reason}`,
    });

    return NextResponse.json({ warning }, { status: 201 });
  } catch (error) {
    console.error("Issue warning error:", error);
    return NextResponse.json(
      { error: "Failed to issue warning." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json();
  const parsed = ackWarningSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing warningId" }, { status: 400 });
  }

  const updated = await prisma.memberWarning.updateMany({
    where: {
      id: parsed.data.warningId,
      churchId: church.id,
      membershipId: membership.id,
    },
    data: { acknowledgedAt: new Date() },
  });

  if (updated.count === 0) {
    return NextResponse.json({ error: "Warning not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

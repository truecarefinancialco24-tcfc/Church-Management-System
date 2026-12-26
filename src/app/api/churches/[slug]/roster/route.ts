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

const rosterSchema = z.object({
  serviceDate: z.string().trim().min(4, "Service date is required").max(30),
  serviceTitle: z.string().trim().min(2).max(120).default("Sunday Worship Service"),
  preacher: z.string().trim().max(120).optional(),
  worshipLeader: z.string().trim().max(120).optional(),
  musicians: z.string().trim().max(260).optional(),
  ushers: z.string().trim().max(260).optional(),
  mediaSound: z.string().trim().max(260).optional(),
  kidsMinistry: z.string().trim().max(200).optional(),
  intercessors: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(600).optional(),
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

  const rosters = await prisma.serviceRoster.findMany({
    where: { churchId: church.id },
    orderBy: { serviceDate: "desc" },
    take: 40,
  });

  return NextResponse.json({ rosters });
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
        { error: "Only Pastors, Church Admins, and Leaders can schedule service rosters." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = rosterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid service roster input" },
        { status: 400 }
      );
    }

    const roster = await prisma.serviceRoster.create({
      data: {
        churchId: church.id,
        serviceDate: parsed.data.serviceDate,
        serviceTitle: parsed.data.serviceTitle,
        preacher: parsed.data.preacher || null,
        worshipLeader: parsed.data.worshipLeader || null,
        musicians: parsed.data.musicians || null,
        ushers: parsed.data.ushers || null,
        mediaSound: parsed.data.mediaSound || null,
        kidsMinistry: parsed.data.kidsMinistry || null,
        intercessors: parsed.data.intercessors || null,
        notes: parsed.data.notes || null,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "SERVICE_ROSTER_CREATED",
      entityType: "ServiceRoster",
      entityId: roster.id,
      details: `Scheduled ${roster.serviceTitle} for ${roster.serviceDate}`,
    });

    return NextResponse.json({ roster }, { status: 201 });
  } catch (error) {
    console.error("Create service roster error:", error);
    return NextResponse.json(
      { error: "Failed to save service roster." },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
  if (!canAccessAdmin(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing roster id" }, { status: 400 });

  await prisma.serviceRoster.deleteMany({
    where: { id, churchId: church.id },
  });

  return NextResponse.json({ ok: true });
}

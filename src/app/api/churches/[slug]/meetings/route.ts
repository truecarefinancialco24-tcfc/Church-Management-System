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

const createMeetingSchema = z.object({
  title: z.string().trim().min(2, "Meeting title is required").max(120),
  category: z
    .enum([
      "LIFE_GROUP",
      "LEADERS_MEETING",
      "PRAYER",
      "DISCIPLESHIP",
      "WORSHIP",
      "GENERAL",
    ])
    .default("LIFE_GROUP"),
  scheduledFor: z.string().trim().max(80).optional(),
  defaultEngine: z.enum(["SFU", "LOW_DATA"]).default("SFU"),
  customLink: z
    .string()
    .trim()
    .url("Please enter a valid URL or leave blank")
    .or(z.literal(""))
    .optional(),
});

const patchMeetingSchema = z.object({
  meetingId: z.string().min(1),
  isActive: z.boolean(),
});

function buildRoomCode(slug: string): string {
  const cleanSlug = slug.replace(/[^a-z0-9]/gi, "").slice(0, 14).toLowerCase();
  const rand = Math.random().toString(36).slice(2, 8);
  return `ch1${cleanSlug}${rand}`;
}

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
  if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const meetings = await prisma.videoMeeting.findMany({
    where: { churchId: church.id },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    take: 30,
  });

  return NextResponse.json({ meetings });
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

    const membership = await getChurchMembership(church.id, user.id);
    if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
      return NextResponse.json(
        { error: "Only approved church members can start video meetings." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createMeetingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid meeting details" },
        { status: 400 }
      );
    }

    const meeting = await prisma.videoMeeting.create({
      data: {
        churchId: church.id,
        title: parsed.data.title,
        category: parsed.data.category,
        roomCode: buildRoomCode(church.slug),
        hostName: user.fullName,
        scheduledFor: parsed.data.scheduledFor || null,
        defaultEngine: parsed.data.defaultEngine,
        customLink: parsed.data.customLink || null,
        isActive: true,
        createdById: user.id,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "VIDEO_MEETING_CREATED",
      entityType: "VideoMeeting",
      entityId: meeting.id,
      details: `Started video meeting "${meeting.title}" (${meeting.category})`,
    });

    return NextResponse.json({ meeting }, { status: 201 });
  } catch (error) {
    console.error("Create video meeting error:", error);
    return NextResponse.json(
      { error: "Failed to create video meeting room." },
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
  const parsed = patchMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const target = await prisma.videoMeeting.findFirst({
    where: { id: parsed.data.meetingId, churchId: church.id },
  });
  if (!target) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  if (target.createdById !== user.id && !canAccessAdmin(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const updated = await prisma.videoMeeting.update({
    where: { id: target.id },
    data: { isActive: parsed.data.isActive },
  });

  return NextResponse.json({ meeting: updated });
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
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const target = await prisma.videoMeeting.findFirst({
    where: { id, churchId: church.id },
  });
  if (!target) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  if (target.createdById !== user.id && !canAccessAdmin(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.videoMeeting.delete({ where: { id: target.id } });
  return NextResponse.json({ ok: true });
}

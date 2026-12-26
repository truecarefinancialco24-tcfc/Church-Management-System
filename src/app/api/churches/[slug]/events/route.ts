import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canPostAnnouncement,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const eventSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(150),
  description: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(150).optional(),
  category: z.string().trim().max(40).optional(),
  eventKind: z.enum(["EVENT", "GOAL_PLAN"]).default("EVENT"),
  goalTarget: z.string().trim().max(300).optional(),
  progressPercent: z.coerce.number().int().min(0).max(100).default(0),
  posterUrl: z.string().trim().max(350000).nullable().optional(),
  startAt: z.string().min(1, "Date is required"),
});

const patchEventSchema = z.object({
  eventId: z.string().min(1),
  progressPercent: z.coerce.number().int().min(0).max(100),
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

  const events = await prisma.churchEvent.findMany({
    where: { churchId: church.id },
    orderBy: { startAt: "asc" },
  });

  return NextResponse.json({ events });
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
    if (!canPostAnnouncement(membership?.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = eventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid event" },
        { status: 400 }
      );
    }

    const event = await prisma.churchEvent.create({
      data: {
        churchId: church.id,
        title: parsed.data.title,
        description: parsed.data.description || null,
        location: parsed.data.location || null,
        category: parsed.data.category || (parsed.data.eventKind === "GOAL_PLAN" ? "GOAL" : "WORSHIP"),
        eventKind: parsed.data.eventKind,
        goalTarget: parsed.data.goalTarget || null,
        progressPercent: parsed.data.progressPercent,
        posterUrl: parsed.data.posterUrl || null,
        startAt: new Date(parsed.data.startAt),
      },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error("Create event error:", error);
    return NextResponse.json({ error: "Failed to create event." }, { status: 500 });
  }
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const membership = await getChurchMembership(church.id, user.id);
    if (!canPostAnnouncement(membership?.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await request.json();
    const parsed = patchEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid progress update" }, { status: 400 });
    }
    const existing = await prisma.churchEvent.findFirst({
      where: { id: parsed.data.eventId, churchId: church.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Event/Goal not found." }, { status: 404 });
    }
    const updated = await prisma.churchEvent.update({
      where: { id: existing.id },
      data: { progressPercent: parsed.data.progressPercent },
    });
    return NextResponse.json({ event: updated });
  } catch (error) {
    console.error("Update goal progress error:", error);
    return NextResponse.json({ error: "Failed to update progress." }, { status: 500 });
  }
}

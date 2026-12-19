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
  title: z.string().trim().min(3, "Event title is required").max(150),
  description: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(150).optional(),
  category: z.string().trim().max(40).optional(),
  posterUrl: z.string().trim().max(350000).nullable().optional(),
  startAt: z.string().min(1, "Event date/time is required"),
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
        category: parsed.data.category || "WORSHIP",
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

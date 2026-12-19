import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canPostAnnouncement,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const announcementSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(160),
  content: z.string().trim().min(5, "Content is required").max(3000),
  category: z.enum(["GENERAL", "MINISTRY", "EVENT", "URGENT", "LEADERSHIP"]).default("GENERAL"),
  isPinned: z.boolean().default(false),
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

  const announcements = await prisma.announcement.findMany({
    where: { churchId: church.id },
    include: {
      author: { select: { id: true, fullName: true } },
    },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ announcements });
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
      return NextResponse.json(
        { error: "Only Pastors, Admins, and Leaders can post announcements." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = announcementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid announcement" },
        { status: 400 }
      );
    }

    const announcement = await prisma.announcement.create({
      data: {
        churchId: church.id,
        authorId: user.id,
        ...parsed.data,
      },
      include: {
        author: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ announcement }, { status: 201 });
  } catch (error) {
    console.error("Create announcement error:", error);
    return NextResponse.json(
      { error: "Failed to publish announcement." },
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
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const membership = await getChurchMembership(church.id, user.id);
  if (!canPostAnnouncement(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing announcement id" }, { status: 400 });
  }

  // Strictly scoped to churchId for multi-tenant safety
  await prisma.announcement.deleteMany({
    where: { id, churchId: church.id },
  });

  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canPostAnnouncement,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const devotionalSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(140),
  scripture: z.string().trim().min(2, "Scripture reference is required").max(100),
  content: z.string().trim().min(5, "Devotional content is required").max(4000),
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

  const devotionals = await prisma.devotional.findMany({
    where: { churchId: church.id },
    include: { author: { select: { id: true, fullName: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ devotionals });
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
        { error: "Only Pastors, Admins, and Leaders can publish devotionals." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = devotionalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid devotional" },
        { status: 400 }
      );
    }

    const devotional = await prisma.devotional.create({
      data: {
        churchId: church.id,
        authorId: user.id,
        title: parsed.data.title,
        scripture: parsed.data.scripture,
        content: parsed.data.content,
        publishedDate: new Date().toISOString().slice(0, 10),
      },
      include: { author: { select: { id: true, fullName: true } } },
    });

    return NextResponse.json({ devotional }, { status: 201 });
  } catch (error) {
    console.error("Create devotional error:", error);
    return NextResponse.json(
      { error: "Failed to publish devotional." },
      { status: 500 }
    );
  }
}

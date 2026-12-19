import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canViewPrivatePrayers,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const prayerSchema = z.object({
  title: z.string().trim().max(120).optional(),
  content: z.string().trim().min(5, "Please share your prayer request").max(2000),
  visibility: z.enum(["PUBLIC", "PASTORS_ONLY"]).default("PUBLIC"),
  isAnonymous: z.boolean().default(false),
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
  const seesAllPrivate = canViewPrivatePrayers(membership?.role);

  const prayers = await prisma.prayerRequest.findMany({
    where: {
      churchId: church.id,
      ...(seesAllPrivate
        ? {}
        : user
          ? {
              OR: [{ visibility: "PUBLIC" }, { authorId: user.id }],
            }
          : { visibility: "PUBLIC" }),
    },
    include: {
      author: { select: { id: true, fullName: true } },
      interactions: user ? { where: { userId: user.id }, select: { id: true } } : false,
    },
    orderBy: { createdAt: "desc" },
  });

  const formatted = prayers.map((p) => ({
    id: p.id,
    title: p.title,
    content: p.content,
    visibility: p.visibility,
    isAnonymous: p.isAnonymous,
    isAnswered: p.isAnswered,
    prayedCount: p.prayedCount,
    createdAt: p.createdAt,
    authorName:
      p.isAnonymous && !seesAllPrivate && p.authorId !== user?.id
        ? "Church Member (Anonymous)"
        : p.author.fullName,
    isOwn: p.authorId === user?.id,
    hasPrayed: Array.isArray(p.interactions) && p.interactions.length > 0,
  }));

  return NextResponse.json({ prayers: formatted, canViewPrivate: seesAllPrivate });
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
      return NextResponse.json(
        { error: "Please sign in to submit a prayer request." },
        { status: 401 }
      );
    }

    const membership = await getChurchMembership(church.id, user.id);
    if (!membership) {
      return NextResponse.json(
        { error: "Please join this church first to post on the Prayer Wall." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = prayerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid prayer request" },
        { status: 400 }
      );
    }

    const prayer = await prisma.prayerRequest.create({
      data: {
        churchId: church.id,
        authorId: user.id,
        title: parsed.data.title || null,
        content: parsed.data.content,
        visibility: parsed.data.visibility,
        isAnonymous: parsed.data.isAnonymous,
      },
    });

    return NextResponse.json({ prayer }, { status: 201 });
  } catch (error) {
    console.error("Create prayer error:", error);
    return NextResponse.json(
      { error: "Failed to submit prayer request." },
      { status: 500 }
    );
  }
}

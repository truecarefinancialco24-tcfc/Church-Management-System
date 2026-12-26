import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";
import { REACTION_TYPES, summarizeReactions } from "@/lib/post-utils";

const reactSchema = z.object({
  reaction: z.enum(REACTION_TYPES).default("LIKE"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string; postId: string }> }
) {
  const { slug, postId } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to react." }, { status: 401 });
  }

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const post = await prisma.churchPost.findFirst({
    where: { id: postId, churchId: church.id, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  let reaction: (typeof REACTION_TYPES)[number] = "LIKE";
  try {
    const raw = await request.json();
    const parsed = reactSchema.safeParse(raw);
    if (parsed.success) reaction = parsed.data.reaction;
  } catch {
    // Empty body defaults to LIKE
  }

  const existing = await prisma.churchPostLike.findUnique({
    where: { postId_userId: { postId, userId: user.id } },
  });

  if (existing) {
    if (existing.reaction === reaction) {
      // Tapping the same reaction again removes it (just like Facebook)
      await prisma.churchPostLike.delete({ where: { id: existing.id } });
    } else {
      // Switching to a different reaction updates it
      await prisma.churchPostLike.update({
        where: { id: existing.id },
        data: { reaction },
      });
    }
  } else {
    await prisma.churchPostLike.create({
      data: { postId, userId: user.id, reaction },
    });
  }

  const allLikes = await prisma.churchPostLike.findMany({
    where: { postId },
    select: { userId: true, reaction: true },
  });

  const summary = summarizeReactions(allLikes, user.id);
  return NextResponse.json({
    ok: true,
    ...summary,
  });
}

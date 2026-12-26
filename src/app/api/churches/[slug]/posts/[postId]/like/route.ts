import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";

export async function POST(
  _request: Request,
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

  const existing = await prisma.churchPostLike.findUnique({
    where: { postId_userId: { postId, userId: user.id } },
  });

  if (existing) {
    await prisma.churchPostLike.delete({ where: { id: existing.id } });
  } else {
    await prisma.churchPostLike.create({
      data: { postId, userId: user.id },
    });
  }

  const likeCount = await prisma.churchPostLike.count({ where: { postId } });
  return NextResponse.json({
    ok: true,
    hasLiked: !existing,
    likeCount,
  });
}

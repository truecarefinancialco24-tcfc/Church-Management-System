import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { moderatePostText } from "@/lib/content-moderation";
import {
  parseCommentReactions,
  REACTION_TYPES,
} from "@/lib/post-utils";

const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(600, "Comment is too long (max 600 characters)."),
  parentCommentId: z.string().trim().max(80).nullable().optional(),
});

const reactCommentSchema = z.object({
  commentId: z.string().min(1),
  reaction: z.enum(REACTION_TYPES).default("LIKE"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string; postId: string }> }
) {
  try {
    const { slug, postId } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in to comment." },
        { status: 401 }
      );
    }
    if (!user.isPlatformAdmin && user.accountStatus === "RESTRICTED") {
      return NextResponse.json(
        {
          error:
            user.statusReason ||
            "Your account is currently restricted and cannot post comments.",
        },
        { status: 403 }
      );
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

    const body = await request.json();
    const parsed = commentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid comment." },
        { status: 400 }
      );
    }

    const modCheck = moderatePostText(parsed.data.content);
    if (!modCheck.allowed) {
      if (membership.role !== "OWNER") {
        await prisma.memberWarning
          .create({
            data: {
              churchId: church.id,
              membershipId: membership.id,
              issuedByName: "ChurchOne Safety System",
              source: "SYSTEM_AUTO",
              category:
                modCheck.category === "NSFW_EXPLICIT"
                  ? "INAPPROPRIATE_MEDIA"
                  : "PROFANITY",
              reason: `Automatic warning: Attempted to post restricted language in comments (${modCheck.category || "GUIDELINES"}).`,
            },
          })
          .catch(() => {});
      }
      return NextResponse.json(
        {
          error:
            modCheck.reason ||
            "Your comment contains restricted language and cannot be posted.",
          moderated: true,
        },
        { status: 400 }
      );
    }

    // Validate optional parentCommentId belongs to this same post
    let verifiedParentId: string | null = null;
    if (parsed.data.parentCommentId) {
      const parent = await prisma.churchPostComment.findFirst({
        where: { id: parsed.data.parentCommentId, postId },
        select: { id: true, parentCommentId: true },
      });
      if (parent) {
        // Keep nesting 1 level deep like Facebook replies
        verifiedParentId = parent.parentCommentId || parent.id;
      }
    }

    const comment = await prisma.churchPostComment.create({
      data: {
        postId,
        authorId: user.id,
        parentCommentId: verifiedParentId,
        content: parsed.data.content,
      },
      include: {
        author: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    return NextResponse.json(
      {
        comment: {
          id: comment.id,
          authorId: comment.authorId,
          authorName: comment.author.fullName,
          authorAvatarUrl: comment.author.avatarUrl,
          parentCommentId: comment.parentCommentId || null,
          content: comment.content,
          reactions: {},
          createdAt: comment.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create post comment error:", error);
    return NextResponse.json(
      { error: "Failed to add comment." },
      { status: 500 }
    );
  }
}

/**
 * PATCH: Toggle / switch Facebook-style reaction (LIKE | HEART | HUG | PRAYER | FUNNY) on a comment!
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string; postId: string }> }
) {
  try {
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

    const body = await request.json();
    const parsed = reactCommentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid reaction." },
        { status: 400 }
      );
    }

    const target = await prisma.churchPostComment.findFirst({
      where: {
        id: parsed.data.commentId,
        postId,
        post: { churchId: church.id },
      },
    });
    if (!target) {
      return NextResponse.json(
        { error: "Comment not found." },
        { status: 404 }
      );
    }

    const map = parseCommentReactions(target.reactions);
    if (map[user.id] === parsed.data.reaction) {
      delete map[user.id];
    } else {
      map[user.id] = parsed.data.reaction;
    }

    await prisma.churchPostComment.update({
      where: { id: target.id },
      data: { reactions: JSON.stringify(map) },
    });

    return NextResponse.json({ ok: true, reactions: map });
  } catch (error) {
    console.error("React comment error:", error);
    return NextResponse.json(
      { error: "Failed to react to comment." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string; postId: string }> }
) {
  const { slug, postId } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const membership = await getChurchMembership(church.id, user.id);

  const { searchParams } = new URL(request.url);
  const commentId = searchParams.get("commentId");
  if (!commentId) {
    return NextResponse.json({ error: "Missing commentId" }, { status: 400 });
  }

  const target = await prisma.churchPostComment.findFirst({
    where: { id: commentId, postId },
  });
  if (!target) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }

  if (target.authorId !== user.id && !canAccessAdmin(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.churchPostComment.delete({ where: { id: target.id } });
  return NextResponse.json({ ok: true });
}

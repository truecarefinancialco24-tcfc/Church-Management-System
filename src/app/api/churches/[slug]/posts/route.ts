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
import { moderatePostText } from "@/lib/content-moderation";

const createPostSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Please write something to share with your church family.")
    .max(2000, "Post is too long (max 2,000 characters)."),
  postType: z
    .enum(["GENERAL", "TESTIMONY", "PRAYER", "VERSE", "LIVE"])
    .default("GENERAL"),
  imageUrl: z.string().trim().max(380000).nullable().optional(),
  imageFlagged: z.boolean().optional(),
});

const patchPostSchema = z.object({
  postId: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT", "TOGGLE_PIN"]),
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
  const isModerator = canAccessAdmin(membership?.role);

  const posts = await prisma.churchPost.findMany({
    where: {
      churchId: church.id,
      ...(isModerator
        ? { status: { in: ["PUBLISHED", "PENDING_REVIEW"] } }
        : user
          ? {
              OR: [
                { status: "PUBLISHED" },
                { status: "PENDING_REVIEW", authorId: user.id },
              ],
            }
          : { status: "PUBLISHED" }),
    },
    include: {
      author: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
      likes: {
        select: { userId: true },
      },
      comments: {
        include: {
          author: { select: { id: true, fullName: true, avatarUrl: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 40,
      },
    },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 50,
  });

  return NextResponse.json({ posts });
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
        { error: "Please sign in to post on the church page." },
        { status: 401 }
      );
    }
    if (!user.isPlatformAdmin && user.accountStatus === "RESTRICTED") {
      return NextResponse.json(
        {
          error:
            user.statusReason ||
            "Your account is currently restricted by the Platform Administrator and cannot publish posts.",
        },
        { status: 403 }
      );
    }

    const membership = await getChurchMembership(church.id, user.id);
    if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
      return NextResponse.json(
        {
          error:
            "Only approved church members can post on this church page.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid post content." },
        { status: 400 }
      );
    }

    // 1. Strict Text Content Safety Check (Bisaya, Tagalog, English bad words, NSFW, restricted links)
    const modCheck = moderatePostText(parsed.data.content);
    if (!modCheck.allowed) {
      // Automatically record a SYSTEM_AUTO violation warning on the member's record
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
              reason: `Automatic warning: Attempted to publish restricted content on the church wall (${modCheck.category || "GUIDELINES"}).`,
            },
          })
          .catch(() => {});
      }
      return NextResponse.json(
        {
          error:
            modCheck.reason ||
            "Your post violates church community guidelines and was blocked. An automatic warning has been recorded.",
          moderated: true,
        },
        { status: 400 }
      );
    }

    // 2. Validate image format if present
    const cleanImage = parsed.data.imageUrl?.trim() || null;
    if (
      cleanImage &&
      !cleanImage.startsWith("data:image/") &&
      !cleanImage.startsWith("https://")
    ) {
      return NextResponse.json(
        { error: "Unsupported photo format." },
        { status: 400 }
      );
    }

    // 3. Photo Moderation Policy:
    //    - Pastors, Admins, Leaders publish immediately (unless auto-flagged borderline)
    //    - Regular Member photos go to Pastor Review Queue so NO nudes/inappropriate images ever appear publicly!
    const isLeaderOrPastor = canAccessAdmin(membership.role);
    const needsPhotoReview =
      Boolean(cleanImage) &&
      (!isLeaderOrPastor || Boolean(parsed.data.imageFlagged));

    const status = needsPhotoReview ? "PENDING_REVIEW" : "PUBLISHED";
    const flagReason = needsPhotoReview
      ? parsed.data.imageFlagged
        ? "Flagged by Photo Safety Filter — requires Pastor approval"
        : "Member photo awaiting Pastor review before appearing publicly"
      : null;

    const created = await prisma.churchPost.create({
      data: {
        churchId: church.id,
        authorId: user.id,
        postType: parsed.data.postType,
        content: parsed.data.content,
        imageUrl: cleanImage,
        status,
        flagReason,
      },
      include: {
        author: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        likes: { select: { userId: true } },
        comments: {
          include: {
            author: { select: { id: true, fullName: true, avatarUrl: true } },
          },
        },
      },
    });

    return NextResponse.json(
      {
        post: {
          id: created.id,
          authorId: created.authorId,
          authorName: created.author.fullName,
          authorAvatarUrl: created.author.avatarUrl,
          authorTitle: membership.ministryTitle || membership.role,
          postType: created.postType,
          content: created.content,
          imageUrl: created.imageUrl,
          status: created.status,
          flagReason: created.flagReason,
          isPinned: created.isPinned,
          createdAt: created.createdAt.toISOString(),
          likeCount: 0,
          hasLiked: false,
          comments: [],
        },
        pendingReview: needsPhotoReview,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create church post error:", error);
    return NextResponse.json(
      { error: "Failed to publish post." },
      { status: 500 }
    );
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
    if (!canAccessAdmin(membership?.role)) {
      return NextResponse.json(
        { error: "Only Pastors, Admins, and Leaders can moderate posts." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = patchPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    }

    const target = await prisma.churchPost.findFirst({
      where: { id: parsed.data.postId, churchId: church.id },
    });
    if (!target) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    if (parsed.data.action === "REJECT") {
      await prisma.churchPost.delete({ where: { id: target.id } });
      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "POST_REJECTED",
        entityType: "ChurchPost",
        entityId: target.id,
        details: "Removed flagged/pending member post",
      });
      return NextResponse.json({ ok: true, deleted: true });
    }

    const updated = await prisma.churchPost.update({
      where: { id: target.id },
      data:
        parsed.data.action === "APPROVE"
          ? { status: "PUBLISHED", flagReason: null }
          : { isPinned: !target.isPinned },
    });

    if (parsed.data.action === "APPROVE") {
      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "POST_APPROVED",
        entityType: "ChurchPost",
        entityId: target.id,
        details: "Approved member photo post for church feed",
      });
    }

    return NextResponse.json({
      ok: true,
      status: updated.status,
      isPinned: updated.isPinned,
    });
  } catch (error) {
    console.error("Moderate post error:", error);
    return NextResponse.json(
      { error: "Failed to moderate post." },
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
  const { searchParams } = new URL(request.url);
  const postId = searchParams.get("postId");
  if (!postId) {
    return NextResponse.json({ error: "Missing postId" }, { status: 400 });
  }

  const target = await prisma.churchPost.findFirst({
    where: { id: postId, churchId: church.id },
  });
  if (!target) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const isAuthor = target.authorId === user.id;
  if (!isAuthor && !canAccessAdmin(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.churchPost.delete({ where: { id: target.id } });
  return NextResponse.json({ ok: true });
}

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
import {
  parseCommentReactions,
  parsePostImages,
  summarizeReactions,
} from "@/lib/post-utils";

const createPostSchema = z.object({
  content: z
    .string()
    .trim()
    .max(2000, "Post is too long (max 2,000 characters).")
    .optional(),
  postType: z
    .enum(["GENERAL", "TESTIMONY", "PRAYER", "VERSE", "LIVE"])
    .default("GENERAL"),
  imageUrl: z.string().trim().max(380000).nullable().optional(),
  imageUrls: z.array(z.string().trim().max(260000)).max(6).optional(),
  videoUrl: z.string().trim().max(780000).nullable().optional(),
  imageFlagged: z.boolean().optional(),
  // Optional client safety-shield telemetry to record an automatic warning when nude media is blocked
  blockedMediaReason: z.string().trim().max(300).optional(),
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

  const [posts, memberships] = await Promise.all([
    prisma.churchPost.findMany({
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
          select: { userId: true, reaction: true },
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
    }),
    prisma.churchMembership.findMany({
      where: { churchId: church.id },
      select: { userId: true, ministryTitle: true, role: true },
    }),
  ]);

  const titleByUserId = new Map(
    memberships.map((m) => [m.userId, m.ministryTitle || m.role])
  );

  const normalized = posts.map((p) => {
    const imgs = parsePostImages(p.imageUrl, p.imageUrls);
    const rx = summarizeReactions(p.likes, user?.id ?? null);
    return {
      id: p.id,
      authorId: p.authorId,
      authorName: p.author.fullName,
      authorAvatarUrl: p.author.avatarUrl,
      authorTitle: titleByUserId.get(p.authorId) || null,
      postType: p.postType,
      content: p.content,
      imageUrl: imgs[0] || null,
      imageUrls: imgs,
      videoUrl: p.videoUrl || null,
      status: p.status,
      flagReason: p.flagReason,
      isPinned: p.isPinned,
      createdAt: p.createdAt.toISOString(),
      likeCount: rx.likeCount,
      hasLiked: rx.hasLiked,
      myReaction: rx.myReaction,
      reactions: rx.reactions,
      comments: p.comments.map((c) => ({
        id: c.id,
        authorId: c.authorId,
        authorName: c.author.fullName,
        authorAvatarUrl: c.author.avatarUrl,
        parentCommentId: c.parentCommentId || null,
        content: c.content,
        reactions: parseCommentReactions(c.reactions),
        createdAt: c.createdAt.toISOString(),
      })),
    };
  });

  return NextResponse.json(
    { posts: normalized },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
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

    // 0. If the client Photo Safety Scanner blocked a nude/explicit image, log an automatic warning
    if (parsed.data.blockedMediaReason) {
      if (membership.role !== "OWNER") {
        await prisma.memberWarning
          .create({
            data: {
              churchId: church.id,
              membershipId: membership.id,
              issuedByName: "ChurchOne Safety System",
              source: "SYSTEM_AUTO",
              category: "INAPPROPRIATE_MEDIA",
              reason: `Automatic restriction: ${parsed.data.blockedMediaReason}`,
            },
          })
          .catch(() => {});
      }
      return NextResponse.json(
        {
          error:
            "Inappropriate or nude photo was automatically blocked by Church Safety Filter.",
          moderated: true,
        },
        { status: 400 }
      );
    }

    // Collect normalized list of photos (up to 6)
    const rawImages: string[] = [];
    if (Array.isArray(parsed.data.imageUrls) && parsed.data.imageUrls.length > 0) {
      for (const img of parsed.data.imageUrls) {
        if (img.trim()) rawImages.push(img.trim());
      }
    } else if (parsed.data.imageUrl && parsed.data.imageUrl.trim()) {
      rawImages.push(parsed.data.imageUrl.trim());
    }

    const contentText = (parsed.data.content || "").trim();
    const cleanVideo = parsed.data.videoUrl?.trim() || null;
    if (!contentText && rawImages.length === 0 && !cleanVideo) {
      return NextResponse.json(
        { error: "Please write a message or attach a photo or video." },
        { status: 400 }
      );
    }

    if (
      cleanVideo &&
      !cleanVideo.startsWith("https://") &&
      !cleanVideo.startsWith("data:video/")
    ) {
      return NextResponse.json(
        {
          error:
            "Unsupported video link. Please paste an https:// YouTube, Facebook, or MP4 video URL, or upload a short clip.",
        },
        { status: 400 }
      );
    }

    // Check restricted domains in video links too
    if (cleanVideo && cleanVideo.startsWith("https://")) {
      const videoMod = moderatePostText(cleanVideo);
      if (!videoMod.allowed) {
        return NextResponse.json(
          { error: videoMod.reason || "This video link is restricted." },
          { status: 400 }
        );
      }
    }

    // 1. Strict Text Content Safety Check (Bisaya, Tagalog, English bad words, NSFW, restricted links)
    if (contentText) {
      const modCheck = moderatePostText(contentText);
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
    }

    // 2. Validate every photo format and total size (Cloudflare D1 row safety < 850KB)
    let totalBytes = 0;
    for (const img of rawImages) {
      if (!img.startsWith("data:image/") && !img.startsWith("https://")) {
        return NextResponse.json(
          { error: "Unsupported photo format." },
          { status: 400 }
        );
      }
      totalBytes += img.length;
    }
    if (totalBytes + (cleanVideo?.length || 0) > 850000) {
      return NextResponse.json(
        {
          error:
            "Attached media is too large. For longer videos, paste a YouTube or Facebook video link instead!",
        },
        { status: 400 }
      );
    }

    // 3. Automatic Anti-Nude Photo Policy:
    //    - High-risk nude photos are ALREADY blocked automatically before upload!
    //    - Borderline flagged photos (imageFlagged === true) go to Pastor Safety Review queue
    //    - Safe photos that pass the automatic safety scan publish immediately to the wall!
    const needsPhotoReview = rawImages.length > 0 && Boolean(parsed.data.imageFlagged);
    const status = needsPhotoReview ? "PENDING_REVIEW" : "PUBLISHED";
    const flagReason = needsPhotoReview
      ? "Borderline photo flagged by Automatic Safety Filter — requires Pastor approval"
      : null;

    const created = await prisma.churchPost.create({
      data: {
        churchId: church.id,
        authorId: user.id,
        postType: parsed.data.postType,
        content: contentText,
        imageUrl: rawImages[0] || null,
        imageUrls: rawImages.length > 0 ? JSON.stringify(rawImages) : null,
        videoUrl: cleanVideo,
        status,
        flagReason,
      },
      include: {
        author: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        likes: { select: { userId: true, reaction: true } },
        comments: {
          include: {
            author: { select: { id: true, fullName: true, avatarUrl: true } },
          },
        },
      },
    });

    const rx = summarizeReactions([], user.id);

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
          imageUrl: rawImages[0] || null,
          imageUrls: rawImages,
          videoUrl: created.videoUrl || null,
          status: created.status,
          flagReason: created.flagReason,
          isPinned: created.isPinned,
          createdAt: created.createdAt.toISOString(),
          likeCount: rx.likeCount,
          hasLiked: rx.hasLiked,
          myReaction: rx.myReaction,
          reactions: rx.reactions,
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

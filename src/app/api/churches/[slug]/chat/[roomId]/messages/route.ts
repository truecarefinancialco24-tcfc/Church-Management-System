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

export const dynamic = "force-dynamic";

const ALLOWED_EMOJIS = ["👍", "❤️", "😂", "😮", "🙏"] as const;

const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .max(1500, "Message is too long (max 1,500 characters).")
    .optional(),
  imageUrl: z.string().trim().max(260000).nullable().optional(),
  replyToId: z.string().trim().max(80).nullable().optional(),
  replyToSnippet: z.string().trim().max(200).nullable().optional(),
});

const reactMessageSchema = z.object({
  messageId: z.string().min(1),
  emoji: z.enum(ALLOWED_EMOJIS),
});

function parseReactions(raw?: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : {};
  } catch {
    return {};
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; roomId: string }> }
) {
  const { slug, roomId } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const participant = await prisma.chatRoomMember.findFirst({
    where: {
      roomId,
      userId: user.id,
      room: { churchId: church.id },
    },
  });
  if (!participant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const messages = await prisma.chatMessage.findMany({
    where: { roomId },
    include: {
      sender: { select: { id: true, fullName: true, avatarUrl: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 120,
  });

  await prisma.chatRoomMember
    .update({
      where: { id: participant.id },
      data: { lastReadAt: new Date() },
    })
    .catch(() => {});

  return NextResponse.json(
    {
      messages: messages.map((m) => ({
        id: m.id,
        senderId: m.senderId,
        senderName: m.sender.fullName,
        senderAvatarUrl: m.sender.avatarUrl,
        content: m.isDeleted ? "Message unsent" : m.content,
        imageUrl: m.isDeleted ? null : m.imageUrl,
        replyToId: m.isDeleted ? null : m.replyToId,
        replyToSnippet: m.isDeleted ? null : m.replyToSnippet,
        reactions: m.isDeleted ? {} : parseReactions(m.reactions),
        isDeleted: m.isDeleted,
        createdAt: m.createdAt.toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string; roomId: string }> }
) {
  try {
    const { slug, roomId } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (!user.isPlatformAdmin && user.accountStatus === "RESTRICTED") {
      return NextResponse.json(
        { error: "Your account is currently restricted and cannot send messages." },
        { status: 403 }
      );
    }

    const membership = await getChurchMembership(church.id, user.id);
    const participant = await prisma.chatRoomMember.findFirst({
      where: {
        roomId,
        userId: user.id,
        room: { churchId: church.id },
      },
    });
    if (!membership || !participant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message" },
        { status: 400 }
      );
    }

    const text = (parsed.data.content || "").trim();
    const imageUrl = parsed.data.imageUrl?.trim() || null;

    if (!text && !imageUrl) {
      return NextResponse.json(
        { error: "Please type a message or attach a photo." },
        { status: 400 }
      );
    }

    if (
      imageUrl &&
      !imageUrl.startsWith("data:image/") &&
      !imageUrl.startsWith("https://")
    ) {
      return NextResponse.json(
        { error: "Unsupported photo format." },
        { status: 400 }
      );
    }

    // Automatic Church Safety Filter in Chat too!
    if (text) {
      const modCheck = moderatePostText(text);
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
                reason: `Automatic warning: Attempted to send restricted language in church chat (${modCheck.category || "GUIDELINES"}).`,
              },
            })
            .catch(() => {});
        }
        return NextResponse.json(
          {
            error:
              modCheck.reason ||
              "Restricted language is not allowed in church messages. An automatic warning has been recorded.",
            moderated: true,
          },
          { status: 400 }
        );
      }
    }

    const [created] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          roomId,
          senderId: user.id,
          content: text || (imageUrl ? "📷 Sent a photo" : ""),
          imageUrl,
          replyToId: parsed.data.replyToId || null,
          replyToSnippet: parsed.data.replyToSnippet || null,
        },
        include: {
          sender: { select: { id: true, fullName: true, avatarUrl: true } },
        },
      }),
      prisma.chatRoom.update({
        where: { id: roomId },
        data: { updatedAt: new Date() },
      }),
    ]);

    return NextResponse.json(
      {
        message: {
          id: created.id,
          senderId: created.senderId,
          senderName: created.sender.fullName,
          senderAvatarUrl: created.sender.avatarUrl,
          content: created.content,
          imageUrl: created.imageUrl,
          replyToId: created.replyToId,
          replyToSnippet: created.replyToSnippet,
          reactions: {},
          isDeleted: false,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Send chat message error:", error);
    return NextResponse.json(
      { error: "Failed to send message." },
      { status: 500 }
    );
  }
}

/**
 * PATCH: Toggle emoji reaction (👍 ❤️ 😂 😮 🙏) on a chat message like Facebook Messenger!
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string; roomId: string }> }
) {
  try {
    const { slug, roomId } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const participant = await prisma.chatRoomMember.findFirst({
      where: { roomId, userId: user.id, room: { churchId: church.id } },
      select: { id: true },
    });
    if (!participant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = reactMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
    }

    const msg = await prisma.chatMessage.findFirst({
      where: { id: parsed.data.messageId, roomId, isDeleted: false },
    });
    if (!msg) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    const map = parseReactions(msg.reactions);
    if (map[user.id] === parsed.data.emoji) {
      delete map[user.id];
    } else {
      map[user.id] = parsed.data.emoji;
    }

    await prisma.chatMessage.update({
      where: { id: msg.id },
      data: { reactions: JSON.stringify(map) },
    });

    return NextResponse.json({ ok: true, reactions: map });
  } catch (error) {
    console.error("React message error:", error);
    return NextResponse.json(
      { error: "Failed to react to message." },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Unsend / Delete a chat message (Sender or Church Pastor/Admin)
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string; roomId: string }> }
) {
  try {
    const { slug, roomId } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getChurchMembership(church.id, user.id);
    const { searchParams } = new URL(request.url);
    const messageId = searchParams.get("messageId");
    if (!messageId) {
      return NextResponse.json({ error: "Missing messageId" }, { status: 400 });
    }

    const msg = await prisma.chatMessage.findFirst({
      where: { id: messageId, roomId, room: { churchId: church.id } },
    });
    if (!msg) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    const isSender = msg.senderId === user.id;
    const isMod = canAccessAdmin(membership?.role);
    if (!isSender && !isMod) {
      return NextResponse.json(
        { error: "You can only unsend your own messages." },
        { status: 403 }
      );
    }

    await prisma.chatMessage.update({
      where: { id: msg.id },
      data: {
        isDeleted: true,
        content: "Message unsent",
        imageUrl: null,
        reactions: "{}",
      },
    });

    return NextResponse.json({ ok: true, messageId: msg.id });
  } catch (error) {
    console.error("Delete chat message error:", error);
    return NextResponse.json(
      { error: "Failed to delete message." },
      { status: 500 }
    );
  }
}

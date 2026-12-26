import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";
import { moderatePostText } from "@/lib/content-moderation";

const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(1500, "Message is too long (max 1,500 characters)."),
});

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
    take: 100,
  });

  await prisma.chatRoomMember
    .update({
      where: { id: participant.id },
      data: { lastReadAt: new Date() },
    })
    .catch(() => {});

  return NextResponse.json({
    messages: messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      senderName: m.sender.fullName,
      senderAvatarUrl: m.sender.avatarUrl,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
    })),
  });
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

    // Automatic Church Safety Filter in Chat too!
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

    const [created] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          roomId,
          senderId: user.id,
          content: parsed.data.content,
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

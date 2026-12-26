import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";

const createChatSchema = z.object({
  kind: z.enum(["DIRECT", "GROUP"]),
  name: z.string().trim().max(80).optional(),
  memberUserIds: z.array(z.string().min(1)).min(1, "Select at least one member"),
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
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rooms = await prisma.chatRoom.findMany({
    where: {
      churchId: church.id,
      members: { some: { userId: user.id } },
    },
    include: {
      members: {
        include: {
          user: { select: { id: true, fullName: true, avatarUrl: true } },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          sender: { select: { id: true, fullName: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return NextResponse.json(
    {
      rooms: rooms.map((r) => ({
        id: r.id,
        kind: r.kind,
        name: r.name,
        createdById: r.createdById,
        updatedAt: r.updatedAt.toISOString(),
        members: r.members.map((m) => ({
          userId: m.userId,
          fullName: m.user.fullName,
          avatarUrl: m.user.avatarUrl,
        })),
        lastMessage: r.messages[0]
          ? {
              id: r.messages[0].id,
              senderId: r.messages[0].senderId,
              senderName: r.messages[0].sender.fullName,
              content: r.messages[0].content,
              createdAt: r.messages[0].createdAt.toISOString(),
            }
          : null,
      })),
    },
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getChurchMembership(church.id, user.id);
    if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
      return NextResponse.json(
        { error: "Only approved church members can use church messaging." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createChatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid chat request." },
        { status: 400 }
      );
    }

    // Verify all invited userIds are approved members of THIS church
    const uniqueOtherIds = Array.from(
      new Set(parsed.data.memberUserIds.filter((uid) => uid !== user.id))
    );
    if (uniqueOtherIds.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one other church member." },
        { status: 400 }
      );
    }

    const validMembers = await prisma.churchMembership.findMany({
      where: {
        churchId: church.id,
        userId: { in: uniqueOtherIds },
        memberStatus: { not: "PENDING_APPROVAL" },
      },
      select: { userId: true },
    });
    const validUserIds = validMembers.map((m) => m.userId);
    if (validUserIds.length === 0) {
      return NextResponse.json(
        { error: "No valid church members selected." },
        { status: 400 }
      );
    }

    // DIRECT 1-on-1 DM: Reuse existing room if one already exists between these 2 users
    if (parsed.data.kind === "DIRECT") {
      const targetUserId = validUserIds[0];
      const existingDirectRooms = await prisma.chatRoom.findMany({
        where: {
          churchId: church.id,
          kind: "DIRECT",
          AND: [
            { members: { some: { userId: user.id } } },
            { members: { some: { userId: targetUserId } } },
          ],
        },
        include: {
          members: {
            include: {
              user: { select: { id: true, fullName: true, avatarUrl: true } },
            },
          },
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
            include: { sender: { select: { id: true, fullName: true } } },
          },
        },
      });

      const exactRoom = existingDirectRooms.find((r) => r.members.length === 2);
      if (exactRoom) {
        return NextResponse.json({
          room: {
            id: exactRoom.id,
            kind: exactRoom.kind,
            name: exactRoom.name,
            createdById: exactRoom.createdById,
            updatedAt: exactRoom.updatedAt.toISOString(),
            members: exactRoom.members.map((m) => ({
              userId: m.userId,
              fullName: m.user.fullName,
              avatarUrl: m.user.avatarUrl,
            })),
            lastMessage: exactRoom.messages[0]
              ? {
                  id: exactRoom.messages[0].id,
                  senderId: exactRoom.messages[0].senderId,
                  senderName: exactRoom.messages[0].sender.fullName,
                  content: exactRoom.messages[0].content,
                  createdAt: exactRoom.messages[0].createdAt.toISOString(),
                }
              : null,
          },
        });
      }

      const created = await prisma.chatRoom.create({
        data: {
          churchId: church.id,
          kind: "DIRECT",
          createdById: user.id,
          members: {
            create: [{ userId: user.id }, { userId: targetUserId }],
          },
        },
        include: {
          members: {
            include: {
              user: { select: { id: true, fullName: true, avatarUrl: true } },
            },
          },
        },
      });

      return NextResponse.json(
        {
          room: {
            id: created.id,
            kind: created.kind,
            name: created.name,
            createdById: created.createdById,
            updatedAt: created.updatedAt.toISOString(),
            members: created.members.map((m) => ({
              userId: m.userId,
              fullName: m.user.fullName,
              avatarUrl: m.user.avatarUrl,
            })),
            lastMessage: null,
          },
        },
        { status: 201 }
      );
    }

    // GROUP CHAT
    const groupName = (parsed.data.name || "").trim();
    if (groupName.length < 2) {
      return NextResponse.json(
        { error: "Please enter a Group Chat name (at least 2 characters)." },
        { status: 400 }
      );
    }

    const allParticipantIds = [user.id, ...validUserIds];
    const createdGroup = await prisma.chatRoom.create({
      data: {
        churchId: church.id,
        kind: "GROUP",
        name: groupName,
        createdById: user.id,
        members: {
          create: allParticipantIds.map((uid) => ({ userId: uid })),
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, fullName: true, avatarUrl: true } },
          },
        },
      },
    });

    return NextResponse.json(
      {
        room: {
          id: createdGroup.id,
          kind: createdGroup.kind,
          name: createdGroup.name,
          createdById: createdGroup.createdById,
          updatedAt: createdGroup.updatedAt.toISOString(),
          members: createdGroup.members.map((m) => ({
            userId: m.userId,
            fullName: m.user.fullName,
            avatarUrl: m.user.avatarUrl,
          })),
          lastMessage: null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create chat room error:", error);
    return NextResponse.json(
      { error: "Failed to start chat." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/churches/[slug]/chat?roomId=...
 * Leaves a group chat or removes/deletes a conversation cleanly.
 */
export async function DELETE(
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

    const { searchParams } = new URL(request.url);
    const roomId = searchParams.get("roomId");
    if (!roomId) {
      return NextResponse.json({ error: "Missing roomId" }, { status: 400 });
    }

    const room = await prisma.chatRoom.findFirst({
      where: {
        id: roomId,
        churchId: church.id,
        members: { some: { userId: user.id } },
      },
      include: { _count: { select: { members: true } } },
    });
    if (!room) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    if (room.kind === "DIRECT" || room.createdById === user.id || room._count.members <= 1) {
      await prisma.chatRoom.delete({ where: { id: room.id } });
    } else {
      await prisma.chatRoomMember.deleteMany({
        where: { roomId: room.id, userId: user.id },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete chat room error:", error);
    return NextResponse.json(
      { error: "Failed to remove conversation." },
      { status: 500 }
    );
  }
}

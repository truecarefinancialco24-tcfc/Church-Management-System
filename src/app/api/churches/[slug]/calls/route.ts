import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const startCallSchema = z.object({
  chatRoomId: z.string().min(1),
  callType: z.enum(["VIDEO", "AUDIO"]).default("VIDEO"),
});

const updateCallSchema = z.object({
  callId: z.string().min(1).optional(),
  roomCode: z.string().min(1).optional(),
  status: z.enum(["ACCEPTED", "DECLINED", "ENDED", "MISSED"]).optional(),
  reaction: z
    .object({
      emoji: z.string().min(1).max(8),
      label: z.string().min(1).max(40),
    })
    .optional(),
});

/**
 * GET /api/churches/[slug]/calls
 * Polled every ~3s by signed-in members to receive live incoming ringing calls
 * (both 1-on-1 personal calls and Group Chat calls) and track outgoing call status.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ incomingCall: null, outgoingCall: null, roomReaction: null });
  }

  const { searchParams } = new URL(request.url);
  const roomCode = searchParams.get("roomCode")?.trim() || null;

  // Fast path: polling live Wave Hand / reactions inside an active video call room
  if (roomCode) {
    const roomCall = await prisma.callSignal.findFirst({
      where: { churchId: church.id, videoRoomCode: roomCode },
      orderBy: { createdAt: "desc" },
      select: { lastReaction: true },
    });
    let roomReaction = null;
    if (roomCall?.lastReaction) {
      try {
        roomReaction = JSON.parse(roomCall.lastReaction);
      } catch {
        roomReaction = null;
      }
    }
    return NextResponse.json(
      { roomReaction },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const cutoff = new Date(Date.now() - 75 * 1000);

  // Find chat rooms this user participates in (for group call ringing)
  const myRoomLinks = await prisma.chatRoomMember.findMany({
    where: { userId: user.id, room: { churchId: church.id } },
    select: { roomId: true },
  });
  const myRoomIds = myRoomLinks.map((r) => r.roomId);

  const [incomingCall, outgoingCall] = await Promise.all([
    prisma.callSignal.findFirst({
      where: {
        churchId: church.id,
        status: "RINGING",
        callerId: { not: user.id },
        createdAt: { gte: cutoff },
        OR: [
          { calleeId: user.id },
          ...(myRoomIds.length > 0
            ? [{ calleeId: null, chatRoomId: { in: myRoomIds } }]
            : []),
        ],
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.callSignal.findFirst({
      where: {
        churchId: church.id,
        callerId: user.id,
        createdAt: { gte: new Date(Date.now() - 120 * 1000) },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json(
    {
      incomingCall: incomingCall
        ? {
            id: incomingCall.id,
            chatRoomId: incomingCall.chatRoomId,
            callerId: incomingCall.callerId,
            callerName: incomingCall.callerName,
            callerAvatarUrl: incomingCall.callerAvatarUrl,
            calleeId: incomingCall.calleeId,
            roomTitle: incomingCall.roomTitle,
            videoRoomCode: incomingCall.videoRoomCode,
            callType: incomingCall.callType,
            status: incomingCall.status,
            createdAt: incomingCall.createdAt.toISOString(),
          }
        : null,
      outgoingCall: outgoingCall
        ? {
            id: outgoingCall.id,
            chatRoomId: outgoingCall.chatRoomId,
            roomTitle: outgoingCall.roomTitle,
            videoRoomCode: outgoingCall.videoRoomCode,
            callType: outgoingCall.callType,
            status: outgoingCall.status,
            createdAt: outgoingCall.createdAt.toISOString(),
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

/**
 * POST /api/churches/[slug]/calls
 * Rings the other person (or group chat members) for a Video or Audio Call!
 */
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
    if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = startCallSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid call request." },
        { status: 400 }
      );
    }

    const room = await prisma.chatRoom.findFirst({
      where: {
        id: parsed.data.chatRoomId,
        churchId: church.id,
        members: { some: { userId: user.id } },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    if (!room) {
      return NextResponse.json(
        { error: "Chat conversation not found." },
        { status: 404 }
      );
    }

    const otherMember =
      room.kind === "DIRECT"
        ? room.members.find((m) => m.userId !== user.id) || null
        : null;

    const roomTitle =
      room.kind === "GROUP"
        ? room.name || "Group Video Call"
        : `${otherMember?.user.fullName || "Member"} & ${user.fullName}`;

    // Unique deterministic room code for this call session
    const videoRoomCode = `ch1call-${room.id.slice(-8)}-${Date.now()
      .toString(36)
      .slice(-4)}`;

    // Cancel any previous lingering RINGING calls started by this user
    await prisma.callSignal.updateMany({
      where: {
        churchId: church.id,
        callerId: user.id,
        status: "RINGING",
      },
      data: { status: "ENDED" },
    });

    const call = await prisma.callSignal.create({
      data: {
        churchId: church.id,
        chatRoomId: room.id,
        callerId: user.id,
        callerName: user.fullName,
        callerAvatarUrl: user.avatarUrl || null,
        calleeId: otherMember ? otherMember.userId : null,
        roomTitle,
        videoRoomCode,
        callType: parsed.data.callType,
        status: "RINGING",
      },
    });

    // Drop a Messenger-style call notice bubble into the chat thread
    await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          roomId: room.id,
          senderId: user.id,
          content:
            parsed.data.callType === "AUDIO"
              ? `📞 Started an Audio Call`
              : `📹 Started a Video Call`,
        },
      }),
      prisma.chatRoom.update({
        where: { id: room.id },
        data: { updatedAt: new Date() },
      }),
    ]);

    return NextResponse.json(
      {
        call: {
          id: call.id,
          chatRoomId: call.chatRoomId,
          callerId: call.callerId,
          callerName: call.callerName,
          calleeId: call.calleeId,
          calleeName: otherMember?.user.fullName || room.name || "Group",
          roomTitle: call.roomTitle,
          videoRoomCode: call.videoRoomCode,
          callType: call.callType,
          status: call.status,
          createdAt: call.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Start call error:", error);
    return NextResponse.json(
      { error: "Failed to initiate call." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/churches/[slug]/calls
 * Accept, Decline, or End a ringing call.
 */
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
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = updateCallSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    // Live Wave Hand / Reaction inside an active Video Call room
    if (parsed.data.reaction && parsed.data.roomCode) {
      const payload = JSON.stringify({
        emoji: parsed.data.reaction.emoji,
        label: parsed.data.reaction.label,
        byName: user.fullName,
        ts: Date.now(),
      });
      const existingRoomCall = await prisma.callSignal.findFirst({
        where: { churchId: church.id, videoRoomCode: parsed.data.roomCode },
        orderBy: { createdAt: "desc" },
      });
      if (existingRoomCall) {
        await prisma.callSignal.update({
          where: { id: existingRoomCall.id },
          data: { lastReaction: payload },
        });
      } else {
        await prisma.callSignal.create({
          data: {
            churchId: church.id,
            callerId: user.id,
            callerName: user.fullName,
            roomTitle: "Church Video Call",
            videoRoomCode: parsed.data.roomCode,
            callType: "VIDEO",
            status: "ACCEPTED",
            lastReaction: payload,
          },
        });
      }
      return NextResponse.json({ ok: true, roomReaction: JSON.parse(payload) });
    }

    if (!parsed.data.callId || !parsed.data.status) {
      return NextResponse.json({ error: "Missing callId or status." }, { status: 400 });
    }

    const target = await prisma.callSignal.findFirst({
      where: { id: parsed.data.callId, churchId: church.id },
    });
    if (!target) {
      return NextResponse.json({ error: "Call not found." }, { status: 404 });
    }

    // Verify caller, callee, or group room participant
    let allowed =
      target.callerId === user.id || target.calleeId === user.id;
    if (!allowed && target.chatRoomId) {
      const part = await prisma.chatRoomMember.findFirst({
        where: { roomId: target.chatRoomId, userId: user.id },
        select: { id: true },
      });
      if (part) allowed = true;
    }
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.callSignal.update({
      where: { id: target.id },
      data: { status: parsed.data.status },
    });

    return NextResponse.json({
      ok: true,
      call: {
        id: updated.id,
        status: updated.status,
        videoRoomCode: updated.videoRoomCode,
        roomTitle: updated.roomTitle,
        callType: updated.callType,
      },
    });
  } catch (error) {
    console.error("Update call status error:", error);
    return NextResponse.json(
      { error: "Failed to update call." },
      { status: 500 }
    );
  }
}

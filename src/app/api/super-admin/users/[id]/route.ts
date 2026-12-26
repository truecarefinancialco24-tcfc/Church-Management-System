import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { sendUserApprovedEmail } from "@/lib/mailer";

const updateUserStatusSchema = z.object({
  accountStatus: z.enum(["ACTIVE", "PENDING", "RESTRICTED", "BLOCKED"]),
  statusReason: z.string().trim().max(300).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentUser();
    if (!admin || !admin.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        isPlatformAdmin: true,
        accountStatus: true,
      },
    });

    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    if (target.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin accounts cannot be restricted or blocked." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = updateUserStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user status." },
        { status: 400 }
      );
    }

    const wasPending = target.accountStatus === "PENDING";
    const nextStatus = parsed.data.accountStatus;
    const nextReason =
      nextStatus === "ACTIVE"
        ? null
        : parsed.data.statusReason !== undefined
          ? parsed.data.statusReason || null
          : null;

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        accountStatus: nextStatus,
        statusReason: nextReason,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        accountStatus: true,
        statusReason: true,
      },
    });

    // Immediately terminate active sessions if user is BLOCKED or moved back to PENDING
    if (nextStatus === "BLOCKED" || nextStatus === "PENDING") {
      await prisma.session.deleteMany({ where: { userId: target.id } });
    }

    // Notify user via Gmail if newly approved from PENDING -> ACTIVE
    if (wasPending && nextStatus === "ACTIVE") {
      await sendUserApprovedEmail({
        toEmail: target.email,
        fullName: target.fullName,
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      user: updated,
      message:
        nextStatus === "ACTIVE"
          ? `${target.fullName} is now ACTIVE and approved.`
          : nextStatus === "RESTRICTED"
            ? `${target.fullName} is now RESTRICTED (cannot post or create churches).`
            : nextStatus === "BLOCKED"
              ? `${target.fullName} has been BLOCKED and signed out immediately.`
              : `${target.fullName} set to PENDING approval.`,
    });
  } catch (error) {
    console.error("Super Admin user PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update user status." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentUser();
    if (!admin || !admin.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, fullName: true, email: true, isPlatformAdmin: true },
    });

    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    if (target.isPlatformAdmin || target.id === admin.id) {
      return NextResponse.json(
        { error: "Platform Super Admin accounts cannot be deleted." },
        { status: 400 }
      );
    }

    // Delete sessions & related records cleanly, then user
    await prisma.session.deleteMany({ where: { userId: target.id } });
    await prisma.churchPostComment.deleteMany({ where: { authorId: target.id } });
    await prisma.churchPostLike.deleteMany({ where: { userId: target.id } });
    await prisma.churchPost.deleteMany({ where: { authorId: target.id } });
    await prisma.churchMembership.deleteMany({ where: { userId: target.id } });
    await prisma.user.delete({ where: { id: target.id } });

    return NextResponse.json({
      ok: true,
      message: `Deleted user "${target.fullName}" permanently.`,
    });
  } catch (error) {
    console.error("Super Admin user DELETE error:", error);
    return NextResponse.json(
      { error: "Failed to delete user account." },
      { status: 500 }
    );
  }
}

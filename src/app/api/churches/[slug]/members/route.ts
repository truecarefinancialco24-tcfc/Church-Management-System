import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import {
  canAccessAdmin,
  canManageRoles,
  generateMemberQrToken,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";
import { getPlan } from "@/lib/plans";

const createMemberSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email or leave blank")
    .toLowerCase()
    .or(z.literal(""))
    .optional(),
  phone: z.string().trim().max(30).optional(),
  role: z.enum(["ADMIN", "TREASURER", "LEADER", "MEMBER"]).default("MEMBER"),
  ministryTitle: z.string().trim().max(80).optional(),
  memberStatus: z
    .enum([
      "ACTIVE",
      "NEW_BELIEVER",
      "LEADER",
      "IN_DISCIPLESHIP",
      "WORKER",
      "VOLUNTEER",
      "FIRST_TIMER",
      "INACTIVE",
    ])
    .default("ACTIVE"),
  ageGroup: z.enum(["ADULT", "YOUNG_PRO", "YOUTH", "KIDS"]).default("ADULT"),
  ministryTeam: z.string().trim().max(80).optional(),
  birthday: z.string().trim().max(20).optional(),
  address: z.string().trim().max(200).optional(),
  familyName: z.string().trim().max(100).optional(),
  discipleshipStage: z.number().int().min(1).max(5).default(1),
  lifeGroupId: z.string().optional(),
  invitedByMembershipId: z.string().trim().max(80).nullable().optional(),
  avatarUrl: z.string().trim().max(260000).nullable().optional(),
});

const updateMemberSchema = z.object({
  membershipId: z.string().min(1),
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(["OWNER", "ADMIN", "TREASURER", "LEADER", "MEMBER"]).optional(),
  ministryTitle: z.string().trim().max(80).nullable().optional(),
  memberStatus: z
    .enum([
      "PENDING_APPROVAL",
      "ACTIVE",
      "NEW_BELIEVER",
      "LEADER",
      "IN_DISCIPLESHIP",
      "WORKER",
      "VOLUNTEER",
      "FIRST_TIMER",
      "INACTIVE",
    ])
    .optional(),
  ageGroup: z.enum(["ADULT", "YOUNG_PRO", "YOUTH", "KIDS"]).optional(),
  ministryTeam: z.string().trim().max(80).nullable().optional(),
  birthday: z.string().trim().max(20).nullable().optional(),
  address: z.string().trim().max(200).nullable().optional(),
  familyName: z.string().trim().max(100).nullable().optional(),
  discipleshipStage: z.number().int().min(1).max(5).optional(),
  discipleshipHealth: z.enum(["GROWING", "STAGNANT", "STOPPED"]).optional(),
  discipleshipNotes: z.string().trim().max(500).nullable().optional(),
  followUpStatus: z.enum(["PENDING", "CONTACTED", "FOLLOWED_UP"]).optional(),
  followUpNotes: z.string().trim().max(500).nullable().optional(),
  canTrackAttendance: z.boolean().optional(),
  invitedByMembershipId: z.string().trim().max(80).nullable().optional(),
  lifeGroupId: z.string().trim().max(80).nullable().optional(),
  avatarUrl: z.string().trim().max(260000).nullable().optional(),
  coverUrl: z.string().trim().max(380000).nullable().optional(),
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
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const members = await prisma.churchMembership.findMany({
    where: { churchId: church.id },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
      lifeGroupLinks: {
        include: {
          lifeGroup: { select: { id: true, name: true, color: true, category: true } },
        },
      },
      attendanceRecords: {
        where: { status: "PRESENT" },
        orderBy: { serviceDate: "desc" },
        take: 8,
      },
    },
    orderBy: [{ joinedAt: "asc" }],
  });

  return NextResponse.json({ members });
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actor = await getChurchMembership(church.id, user.id);
    if (!canAccessAdmin(actor?.role)) {
      return NextResponse.json(
        { error: "Only Pastors, Admins, and Leaders can add members." },
        { status: 403 }
      );
    }

    // Plan member limit check
    const plan = getPlan(church.planTier);
    if (plan.limits.maxMembers !== null) {
      const currentCount = await prisma.churchMembership.count({
        where: { churchId: church.id },
      });
      if (currentCount >= plan.limits.maxMembers) {
        return NextResponse.json(
          {
            error: `You reached the ${plan.name} plan limit of ${plan.limits.maxMembers} members. Upgrade to Advance or Pro to add more members.`,
            upgradeRequired: true,
          },
          { status: 402 }
        );
      }
    }

    const body = await request.json();
    const parsed = createMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid member details" },
        { status: 400 }
      );
    }

    const providedEmail = parsed.data.email?.trim().toLowerCase() || "";
    const resolvedEmail =
      providedEmail ||
      `member-${church.slug.slice(0, 14)}-${Date.now().toString(36)}${Math.random()
        .toString(36)
        .slice(2, 6)}@noemail.churchone.local`;

    let targetUser = providedEmail
      ? await prisma.user.findUnique({ where: { email: providedEmail } })
      : null;

    if (!targetUser) {
      const tempHash = await hashPassword("password123");
      targetUser = await prisma.user.create({
        data: {
          email: resolvedEmail,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone || null,
          avatarUrl: parsed.data.avatarUrl || null,
          passwordHash: tempHash,
        },
      });
    } else if (parsed.data.avatarUrl) {
      targetUser = await prisma.user.update({
        where: { id: targetUser.id },
        data: { avatarUrl: parsed.data.avatarUrl },
      });
    }

    const existingMembership = await getChurchMembership(church.id, targetUser.id);
    if (existingMembership) {
      return NextResponse.json(
        { error: "This person is already a member of this church." },
        { status: 409 }
      );
    }

    // Leaders can only add regular members under their own downline; Owner/Admin can assign higher roles & any leader
    const canAssignHighRoles = actor?.role === "OWNER" || actor?.role === "ADMIN";
    const safeRole = !canAssignHighRoles
      ? "MEMBER"
      : actor?.role !== "OWNER" && parsed.data.role === "TREASURER"
        ? "MEMBER"
        : parsed.data.role;

    const inviterId =
      parsed.data.invitedByMembershipId !== undefined
        ? parsed.data.invitedByMembershipId || null
        : actor?.id || null;

    const created = await prisma.churchMembership.create({
      data: {
        churchId: church.id,
        userId: targetUser.id,
        role: safeRole,
        ministryTitle: parsed.data.ministryTitle || null,
        memberStatus: parsed.data.memberStatus,
        ageGroup: parsed.data.ageGroup,
        ministryTeam: parsed.data.ministryTeam || null,
        birthday: parsed.data.birthday || null,
        address: parsed.data.address || null,
        familyName: parsed.data.familyName || null,
        discipleshipStage: parsed.data.discipleshipStage,
        invitedByMembershipId: inviterId,
        qrToken: generateMemberQrToken(church.slug),
        ...(parsed.data.lifeGroupId
          ? {
              lifeGroupLinks: {
                create: { lifeGroupId: parsed.data.lifeGroupId },
              },
            }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            coverUrl: true,
          },
        },
        lifeGroupLinks: {
          include: {
            lifeGroup: { select: { id: true, name: true, color: true, category: true } },
          },
        },
        attendanceRecords: true,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "MEMBER_ADDED",
      entityType: "ChurchMembership",
      entityId: created.id,
      details: `Added member ${targetUser.fullName} (${safeRole})`,
    });

    return NextResponse.json({ member: created }, { status: 201 });
  } catch (error) {
    console.error("Create member error:", error);
    return NextResponse.json({ error: "Failed to add member." }, { status: 500 });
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
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actorMembership = await getChurchMembership(church.id, user.id);
    if (!canAccessAdmin(actorMembership?.role)) {
      return NextResponse.json(
        { error: "Only Pastors, Admins, and Leaders can update member records." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid member update" },
        { status: 400 }
      );
    }

    const target = await prisma.churchMembership.findFirst({
      where: { id: parsed.data.membershipId, churchId: church.id },
      include: { user: { select: { fullName: true } } },
    });

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    // Role change requires Owner or Admin
    if (parsed.data.role && parsed.data.role !== target.role) {
      if (!canManageRoles(actorMembership?.role)) {
        return NextResponse.json(
          { error: "Only the Church Owner or Admin can change roles." },
          { status: 403 }
        );
      }
      if (
        actorMembership?.role !== "OWNER" &&
        (parsed.data.role === "OWNER" ||
          parsed.data.role === "TREASURER" ||
          target.role === "OWNER" ||
          target.role === "TREASURER")
      ) {
        return NextResponse.json(
          { error: "Only the Senior Pastor / Church Owner can assign Owner or Treasurer roles." },
          { status: 403 }
        );
      }
      if (target.userId === user.id && parsed.data.role !== "OWNER" && target.role === "OWNER") {
        return NextResponse.json(
          { error: "You cannot remove your own Owner role directly." },
          { status: 400 }
        );
      }
    }

    // STRICT PROFILE PRIVACY: Only the member themselves can edit their own personal
    // details (name, phone, birthday, address, profile pic, cover photo).
    // Pastors/Admins can view member profiles and manage church designation/roles/warnings only!
    const isSelf = target.userId === user.id;

    if (
      isSelf &&
      (parsed.data.avatarUrl !== undefined ||
        parsed.data.coverUrl !== undefined ||
        parsed.data.fullName !== undefined ||
        parsed.data.phone !== undefined)
    ) {
      await prisma.user.update({
        where: { id: target.userId },
        data: {
          ...(parsed.data.avatarUrl !== undefined
            ? { avatarUrl: parsed.data.avatarUrl }
            : {}),
          ...(parsed.data.coverUrl !== undefined
            ? { coverUrl: parsed.data.coverUrl }
            : {}),
          ...(parsed.data.fullName !== undefined
            ? { fullName: parsed.data.fullName }
            : {}),
          ...(parsed.data.phone !== undefined
            ? { phone: parsed.data.phone || null }
            : {}),
        },
      });
    }

    // Optional Life Group transfer / assignment
    if (parsed.data.lifeGroupId !== undefined) {
      await prisma.lifeGroupMember.deleteMany({
        where: { membershipId: target.id },
      });
      if (parsed.data.lifeGroupId) {
        const validGroup = await prisma.lifeGroup.findFirst({
          where: { id: parsed.data.lifeGroupId, churchId: church.id },
          select: { id: true },
        });
        if (validGroup) {
          await prisma.lifeGroupMember.create({
            data: {
              lifeGroupId: validGroup.id,
              membershipId: target.id,
            },
          });
        }
      }
    }

    // Prevent self-referencing inviter cycle
    const safeInviterId =
      parsed.data.invitedByMembershipId !== undefined
        ? parsed.data.invitedByMembershipId &&
          parsed.data.invitedByMembershipId !== target.id
          ? parsed.data.invitedByMembershipId
          : null
        : undefined;

    const updated = await prisma.churchMembership.update({
      where: { id: target.id },
      data: {
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.ministryTitle !== undefined
          ? { ministryTitle: parsed.data.ministryTitle || null }
          : {}),
        ...(parsed.data.memberStatus ? { memberStatus: parsed.data.memberStatus } : {}),
        ...(parsed.data.ageGroup ? { ageGroup: parsed.data.ageGroup } : {}),
        ...(parsed.data.ministryTeam !== undefined
          ? { ministryTeam: parsed.data.ministryTeam || null }
          : {}),
        ...(isSelf && parsed.data.birthday !== undefined
          ? { birthday: parsed.data.birthday || null }
          : {}),
        ...(isSelf && parsed.data.address !== undefined
          ? { address: parsed.data.address || null }
          : {}),
        ...(isSelf && parsed.data.familyName !== undefined
          ? { familyName: parsed.data.familyName || null }
          : {}),
        ...(parsed.data.discipleshipStage !== undefined
          ? { discipleshipStage: parsed.data.discipleshipStage }
          : {}),
        ...(parsed.data.discipleshipHealth !== undefined
          ? { discipleshipHealth: parsed.data.discipleshipHealth }
          : {}),
        ...(parsed.data.discipleshipNotes !== undefined
          ? { discipleshipNotes: parsed.data.discipleshipNotes || null }
          : {}),
        ...(parsed.data.followUpStatus !== undefined
          ? {
              followUpStatus: parsed.data.followUpStatus,
              lastFollowedUpAt:
                parsed.data.followUpStatus === "PENDING" ? null : new Date(),
              followedUpByName:
                parsed.data.followUpStatus === "PENDING"
                  ? null
                  : user.fullName,
            }
          : {}),
        ...(parsed.data.followUpNotes !== undefined
          ? { followUpNotes: parsed.data.followUpNotes || null }
          : {}),
        ...(parsed.data.canTrackAttendance !== undefined &&
        canManageRoles(actorMembership?.role)
          ? { canTrackAttendance: parsed.data.canTrackAttendance }
          : {}),
        ...(safeInviterId !== undefined
          ? { invitedByMembershipId: safeInviterId }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            coverUrl: true,
          },
        },
        lifeGroupLinks: {
          include: {
            lifeGroup: { select: { id: true, name: true, color: true, category: true } },
          },
        },
      },
    });

    if (parsed.data.role && parsed.data.role !== target.role) {
      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "MEMBER_ROLE_CHANGED",
        entityType: "ChurchMembership",
        entityId: target.id,
        details: `Changed ${target.user.fullName} role from ${target.role} to ${parsed.data.role}`,
      });
    } else if (
      parsed.data.discipleshipStage !== undefined &&
      parsed.data.discipleshipStage !== target.discipleshipStage
    ) {
      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "DISCIPLESHIP_UPDATED",
        entityType: "ChurchMembership",
        entityId: target.id,
        details: `Updated ${target.user.fullName} discipleship journey to Stage ${parsed.data.discipleshipStage}`,
      });
    } else if (parsed.data.followUpStatus !== undefined) {
      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "MEMBER_FOLLOW_UP_LOGGED",
        entityType: "ChurchMembership",
        entityId: target.id,
        details: `Marked ${target.user.fullName} follow-up as ${parsed.data.followUpStatus}${
          parsed.data.followUpNotes
            ? `: ${parsed.data.followUpNotes.slice(0, 100)}`
            : ""
        }`,
      });
    }

    return NextResponse.json({ member: updated });
  } catch (error) {
    console.error("Update member error:", error);
    return NextResponse.json({ error: "Failed to update member." }, { status: 500 });
  }
}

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
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actorMembership = await getChurchMembership(church.id, user.id);
    if (!canManageRoles(actorMembership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor or Church Admin can decline/remove member requests." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const membershipId = searchParams.get("membershipId");
    if (!membershipId) {
      return NextResponse.json({ error: "Missing membershipId" }, { status: 400 });
    }

    const target = await prisma.churchMembership.findFirst({
      where: { id: membershipId, churchId: church.id },
      include: { user: { select: { fullName: true } } },
    });

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }
    if (target.role === "OWNER") {
      return NextResponse.json(
        { error: "Cannot remove the Senior Pastor / Church Owner." },
        { status: 400 }
      );
    }

    await prisma.churchMembership.delete({ where: { id: target.id } });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "MEMBER_REMOVED",
      entityType: "ChurchMembership",
      entityId: target.id,
      details: `Declined/removed ${target.user.fullName} from church`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete member error:", error);
    return NextResponse.json(
      { error: "Failed to remove member." },
      { status: 500 }
    );
  }
}

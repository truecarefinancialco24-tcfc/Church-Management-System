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
import { getPlan } from "@/lib/plans";

const groupCategories = [
  "LIFE_GROUP",
  "YOUTH",
  "YOUNG_PRO",
  "KIDS",
  "WOMEN",
  "MEN",
  "WORSHIP",
  "MEDIA",
  "PRAYER",
  "VOLUNTEER",
  "MINISTRY",
] as const;

const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name is required").max(80),
  category: z.enum(groupCategories).default("LIFE_GROUP"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e5b454"),
  leaderName: z.string().trim().max(100).optional(),
  schedule: z.string().trim().max(120).optional(),
  description: z.string().trim().max(400).optional(),
});

const editGroupSchema = z.object({
  lifeGroupId: z.string().min(1),
  name: z.string().trim().min(2, "Group name is required").max(80),
  category: z.enum(groupCategories),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  leaderName: z.string().trim().max(100).nullable().optional(),
  schedule: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(400).nullable().optional(),
});

const toggleMemberSchema = z.object({
  lifeGroupId: z.string().min(1),
  membershipId: z.string().min(1),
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

  const groups = await prisma.lifeGroup.findMany({
    where: { churchId: church.id },
    include: {
      members: {
        include: {
          membership: {
            include: {
              user: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ groups });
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
        { error: "Only Pastors, Admins, and Leaders can create Life Groups." },
        { status: 403 }
      );
    }

    const plan = getPlan(church.planTier);
    if (plan.limits.maxLifeGroups !== null) {
      const groupCount = await prisma.lifeGroup.count({
        where: { churchId: church.id },
      });
      if (groupCount >= plan.limits.maxLifeGroups) {
        return NextResponse.json(
          {
            error: `Basic plan supports up to ${plan.limits.maxLifeGroups} Life Groups. Upgrade to Advance or Pro for Unlimited Life Groups.`,
            upgradeRequired: true,
          },
          { status: 402 }
        );
      }
    }

    const body = await request.json();
    const parsed = createGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid Life Group details" },
        { status: 400 }
      );
    }

    const group = await prisma.lifeGroup.create({
      data: {
        churchId: church.id,
        name: parsed.data.name,
        category: parsed.data.category,
        color: parsed.data.color,
        leaderName: parsed.data.leaderName || user.fullName,
        schedule: parsed.data.schedule || null,
        description: parsed.data.description || null,
      },
      include: { members: true },
    });

    return NextResponse.json({ group }, { status: 201 });
  } catch (error) {
    console.error("Create life group error:", error);
    return NextResponse.json({ error: "Failed to create Life Group." }, { status: 500 });
  }
}

export async function PUT(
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
        { error: "Only Pastors, Admins, and Leaders can edit Life Groups." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = editGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid Life Group details" },
        { status: 400 }
      );
    }

    const existing = await prisma.lifeGroup.findFirst({
      where: { id: parsed.data.lifeGroupId, churchId: church.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Life Group not found." }, { status: 404 });
    }

    const group = await prisma.lifeGroup.update({
      where: { id: existing.id },
      data: {
        name: parsed.data.name,
        category: parsed.data.category,
        color: parsed.data.color,
        leaderName: parsed.data.leaderName?.trim() || null,
        schedule: parsed.data.schedule?.trim() || null,
        description: parsed.data.description?.trim() || null,
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "LIFE_GROUP_UPDATED",
      entityType: "LifeGroup",
      entityId: group.id,
      details: `Updated Life Group "${group.name}"`,
    });

    return NextResponse.json({ group });
  } catch (error) {
    console.error("Edit life group error:", error);
    return NextResponse.json(
      { error: "Failed to update Life Group." },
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
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actor = await getChurchMembership(church.id, user.id);
    if (!actor) {
      return NextResponse.json({ error: "Join church first." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = toggleMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    // Members can toggle themselves; leaders/admins/pastors can add or remove any church member
    if (!canAccessAdmin(actor.role) && parsed.data.membershipId !== actor.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [group, targetMem] = await Promise.all([
      prisma.lifeGroup.findFirst({
        where: { id: parsed.data.lifeGroupId, churchId: church.id },
      }),
      prisma.churchMembership.findFirst({
        where: { id: parsed.data.membershipId, churchId: church.id },
        include: { user: { select: { fullName: true } } },
      }),
    ]);

    if (!group || !targetMem) {
      return NextResponse.json({ error: "Group or member not found." }, { status: 404 });
    }

    const existing = await prisma.lifeGroupMember.findUnique({
      where: {
        lifeGroupId_membershipId: {
          lifeGroupId: group.id,
          membershipId: targetMem.id,
        },
      },
    });

    if (existing) {
      await prisma.lifeGroupMember.delete({ where: { id: existing.id } });
      return NextResponse.json({
        joined: false,
        memberName: targetMem.user.fullName,
      });
    } else {
      await prisma.lifeGroupMember.create({
        data: { lifeGroupId: group.id, membershipId: targetMem.id },
      });
      return NextResponse.json({
        joined: true,
        memberName: targetMem.user.fullName,
      });
    }
  } catch (error) {
    console.error("Toggle life group member error:", error);
    return NextResponse.json({ error: "Failed to update group." }, { status: 500 });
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const actor = await getChurchMembership(church.id, user.id);
    if (!canAccessAdmin(actor?.role)) {
      return NextResponse.json(
        { error: "Only Pastors, Admins, and Leaders can delete Life Groups." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const lifeGroupId = searchParams.get("lifeGroupId");
    if (!lifeGroupId) {
      return NextResponse.json({ error: "Missing lifeGroupId" }, { status: 400 });
    }

    const group = await prisma.lifeGroup.findFirst({
      where: { id: lifeGroupId, churchId: church.id },
      select: { id: true, name: true },
    });
    if (!group) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }

    await prisma.lifeGroup.delete({ where: { id: group.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete life group error:", error);
    return NextResponse.json(
      { error: "Failed to delete Life Group." },
      { status: 500 }
    );
  }
}

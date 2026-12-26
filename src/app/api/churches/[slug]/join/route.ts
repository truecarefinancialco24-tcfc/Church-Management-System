import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  generateMemberQrToken,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const joinSchema = z.object({
  familyName: z.string().trim().max(100).optional(),
  memberStatus: z
    .enum(["ACTIVE", "NEW_BELIEVER", "FIRST_TIMER", "GUEST"])
    .default("ACTIVE"),
  ageGroup: z.enum(["ADULT", "YOUNG_PRO", "YOUTH", "KIDS"]).default("ADULT"),
  invitedByMembershipId: z.string().trim().max(80).optional(),
});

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
        { error: "Please sign in first to join this church." },
        { status: 401 }
      );
    }

    const existing = await getChurchMembership(church.id, user.id);
    if (existing) {
      return NextResponse.json({ membership: existing });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = joinSchema.safeParse(body);

    let verifiedInviterId: string | null = null;
    if (parsed.success && parsed.data.invitedByMembershipId) {
      const inviter = await prisma.churchMembership.findFirst({
        where: { id: parsed.data.invitedByMembershipId, churchId: church.id },
        select: { id: true },
      });
      if (inviter) verifiedInviterId = inviter.id;
    }

    const membership = await prisma.churchMembership.create({
      data: {
        churchId: church.id,
        userId: user.id,
        role: "MEMBER",
        ministryTitle: "Member",
        memberStatus: parsed.success ? parsed.data.memberStatus : "ACTIVE",
        ageGroup: parsed.success ? parsed.data.ageGroup : "ADULT",
        familyName: parsed.success ? parsed.data.familyName || null : null,
        invitedByMembershipId: verifiedInviterId,
        qrToken: generateMemberQrToken(church.slug),
      },
    });

    return NextResponse.json({ membership }, { status: 201 });
  } catch (error) {
    console.error("Join church error:", error);
    return NextResponse.json(
      { error: "Failed to join church." },
      { status: 500 }
    );
  }
}

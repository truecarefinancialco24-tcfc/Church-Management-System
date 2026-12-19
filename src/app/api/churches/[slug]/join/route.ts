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
  memberStatus: z.enum(["ACTIVE", "FIRST_TIMER", "GUEST"]).default("ACTIVE"),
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

    const membership = await prisma.churchMembership.create({
      data: {
        churchId: church.id,
        userId: user.id,
        role: "MEMBER",
        memberStatus: parsed.success ? parsed.data.memberStatus : "ACTIVE",
        familyName: parsed.success ? parsed.data.familyName || null : null,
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

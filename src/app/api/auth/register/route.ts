import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword } from "@/lib/auth";
import { generateMemberQrToken, getChurchBySlug } from "@/lib/tenant";

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z.string().trim().max(30).optional(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  churchSlug: z.string().trim().max(80).optional(),
  invitedByMembershipId: z.string().trim().max(80).optional(),
  ageGroup: z.enum(["ADULT", "YOUNG_PRO", "YOUTH", "KIDS"]).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone || null,
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        isPlatformAdmin: true,
      },
    });

    // If registering directly from a Church QR or Leader Invite QR, auto-join that church!
    if (parsed.data.churchSlug) {
      const church = await getChurchBySlug(parsed.data.churchSlug);
      if (church && church.accountStatus === "ACTIVE") {
        let verifiedInviterId: string | null = null;
        if (parsed.data.invitedByMembershipId) {
          const inviter = await prisma.churchMembership.findFirst({
            where: {
              id: parsed.data.invitedByMembershipId,
              churchId: church.id,
            },
            select: { id: true },
          });
          if (inviter) verifiedInviterId = inviter.id;
        }
        await prisma.churchMembership.create({
          data: {
            churchId: church.id,
            userId: user.id,
            role: "MEMBER",
            ministryTitle: "Member",
            memberStatus: "NEW_BELIEVER",
            ageGroup: parsed.data.ageGroup || "ADULT",
            invitedByMembershipId: verifiedInviterId,
            qrToken: generateMemberQrToken(church.slug),
          },
        });
      }
    }

    await createSession(user.id);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("Register error:", error);
    return NextResponse.json(
      { error: "Failed to create account." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageChurch,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";
import { generateSixDigitOtp, hashOtpCode } from "@/lib/mailer";
import { formatDisplayEmail } from "@/lib/format";
import { formatDisplayPhone, normalizePhoneNumber } from "@/lib/sms";

const schema = z.object({
  membershipId: z.string().min(1),
});

/**
 * Generates a 1-time 6-digit Password Recovery Code (valid 15 minutes)
 * that a Pastor / Church Admin can hand to a locked-out member so the
 * member can set their OWN new password without needing SMS OTP yet.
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

    const actor = await getCurrentUser();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actorMembership = await getChurchMembership(church.id, actor.id);
    if (!actor.isPlatformAdmin && !canManageChurch(actorMembership?.role)) {
      return NextResponse.json(
        {
          error:
            "Only the Senior Pastor or Church Admin can issue a member password recovery code.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Missing membershipId." },
        { status: 400 }
      );
    }

    const target = await prisma.churchMembership.findFirst({
      where: { id: parsed.data.membershipId, churchId: church.id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            isPlatformAdmin: true,
          },
        },
      },
    });

    if (!target) {
      return NextResponse.json(
        { error: "Member not found in this church." },
        { status: 404 }
      );
    }

    // Never allow issuing recovery codes for Platform Super Admin accounts
    if (target.user.isPlatformAdmin && !actor.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Cannot issue recovery code for a Platform Admin account." },
        { status: 403 }
      );
    }

    const keys: string[] = [];
    const normalizedPhone = normalizePhoneNumber(target.user.phone);
    if (normalizedPhone) keys.push(normalizedPhone);

    const realEmail = formatDisplayEmail(target.user.email);
    if (realEmail) keys.push(realEmail.toLowerCase());

    if (keys.length === 0) {
      keys.push(target.user.email.toLowerCase());
    }

    const code = generateSixDigitOtp();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    for (const key of keys) {
      await prisma.emailOtp.updateMany({
        where: { email: key, purpose: "PASSWORD_RESET", usedAt: null },
        data: { usedAt: new Date() },
      });
      const codeHash = await hashOtpCode(key, code);
      await prisma.emailOtp.create({
        data: {
          email: key,
          codeHash,
          purpose: "PASSWORD_RESET",
          expiresAt,
        },
      });
    }

    await logAudit({
      churchId: church.id,
      actorId: actor.id,
      action: "MEMBER_RECOVERY_CODE_ISSUED",
      entityType: "ChurchMembership",
      entityId: target.id,
      details: `Issued 15-min password recovery code for ${target.user.fullName}`,
    });

    const loginHint = normalizedPhone
      ? formatDisplayPhone(normalizedPhone)
      : realEmail || target.user.email;
    const rawLoginParam = normalizedPhone
      ? normalizedPhone.startsWith("+63")
        ? `0${normalizedPhone.slice(3)}`
        : normalizedPhone
      : realEmail || target.user.email;
    const origin = new URL(request.url).origin;
    const recoveryUrl = `${origin}/auth?mode=recover&id=${encodeURIComponent(
      rawLoginParam
    )}&code=${encodeURIComponent(code)}`;

    return NextResponse.json({
      ok: true,
      code,
      memberName: target.user.fullName,
      loginHint,
      recoveryUrl,
      expiresMinutes: 15,
    });
  } catch (error) {
    console.error("Issue recovery code error:", error);
    return NextResponse.json(
      { error: "Failed to generate recovery code." },
      { status: 500 }
    );
  }
}

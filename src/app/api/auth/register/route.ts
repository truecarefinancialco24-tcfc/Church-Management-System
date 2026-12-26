import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword } from "@/lib/auth";
import { generateMemberQrToken, getChurchBySlug } from "@/lib/tenant";
import {
  getMailerStatus,
  hashOtpCode,
  notifySuperAdminNewUser,
} from "@/lib/mailer";
import {
  getSmsStatus,
  normalizePhoneNumber,
  phoneLookupVariants,
} from "@/lib/sms";

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  signupMethod: z.enum(["EMAIL", "PHONE"]).default("EMAIL"),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .toLowerCase()
    .or(z.literal(""))
    .optional(),
  phone: z.string().trim().max(30).optional(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  otpCode: z.string().trim().max(10).optional(),
  churchSlug: z.string().trim().max(80).optional(),
  invitedByMembershipId: z.string().trim().max(80).optional(),
  ageGroup: z.enum(["ADULT", "YOUNG_PRO", "YOUTH", "KIDS"]).optional(),
});

async function verifySignupOtp(
  target: string,
  purpose: "SIGNUP_EMAIL" | "SIGNUP_PHONE",
  code: string
): Promise<{ ok: true; otpId: string } | { ok: false; error: string }> {
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: "Please enter the 6-digit verification code." };
  }

  const latest = await prisma.emailOtp.findFirst({
    where: { email: target, purpose, usedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!latest || latest.expiresAt.getTime() < Date.now()) {
    return {
      ok: false,
      error: "Verification code is invalid or expired. Please request a new code.",
    };
  }

  if (latest.attempts >= 5) {
    await prisma.emailOtp.update({
      where: { id: latest.id },
      data: { usedAt: new Date() },
    });
    return {
      ok: false,
      error: "Too many wrong attempts. Please request a new verification code.",
    };
  }

  const candidateHash = await hashOtpCode(target, code);
  if (candidateHash !== latest.codeHash) {
    await prisma.emailOtp.update({
      where: { id: latest.id },
      data: { attempts: { increment: 1 } },
    });
    return {
      ok: false,
      error: "Incorrect 6-digit verification code. Please check and try again.",
    };
  }

  return { ok: true, otpId: latest.id };
}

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

    const method = parsed.data.signupMethod;
    const rawEmail = (parsed.data.email || "").trim().toLowerCase();
    const rawPhone = (parsed.data.phone || "").trim();
    const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : null;

    if (rawPhone && !normalizedPhone) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid mobile number (e.g., 09XX-XXX-XXXX or +639XXXXXXXXX).",
        },
        { status: 400 }
      );
    }

    if (method === "EMAIL" && !rawEmail) {
      return NextResponse.json(
        { error: "Email address is required when signing up with Email." },
        { status: 400 }
      );
    }

    if (method === "PHONE" && !normalizedPhone) {
      return NextResponse.json(
        { error: "Mobile number is required when signing up with Phone." },
        { status: 400 }
      );
    }

    // Duplicate email check
    if (rawEmail) {
      const existingEmail = await prisma.user.findUnique({
        where: { email: rawEmail },
        select: { id: true },
      });
      if (existingEmail) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
    }

    // Duplicate phone check
    if (normalizedPhone) {
      const existingPhone = await prisma.user.findFirst({
        where: { phone: { in: phoneLookupVariants(normalizedPhone) } },
        select: { id: true },
      });
      if (existingPhone) {
        return NextResponse.json(
          { error: "An account with this mobile number already exists." },
          { status: 409 }
        );
      }
    }

    // Channel-based OTP Verification
    const mailer = getMailerStatus();
    const sms = getSmsStatus();
    let verifiedOtpId: string | null = null;

    if (method === "EMAIL") {
      if (mailer.configured) {
        const check = await verifySignupOtp(
          rawEmail,
          "SIGNUP_EMAIL",
          (parsed.data.otpCode || "").trim()
        );
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
        verifiedOtpId = check.otpId;
      }
    } else {
      // method === "PHONE"
      if (sms.configured && normalizedPhone) {
        const check = await verifySignupOtp(
          normalizedPhone,
          "SIGNUP_PHONE",
          (parsed.data.otpCode || "").trim()
        );
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
        verifiedOtpId = check.otpId;
      } else if (rawEmail && mailer.configured && parsed.data.otpCode?.trim()) {
        // Optional email fallback verification when SMS gateway isn't active yet
        const check = await verifySignupOtp(
          rawEmail,
          "SIGNUP_EMAIL",
          parsed.data.otpCode.trim()
        );
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
        verifiedOtpId = check.otpId;
      }
    }

    const finalEmail =
      rawEmail ||
      `phone-${(normalizedPhone || "").replace(/\D/g, "")}@phone.churchone.local`;

    const platformSettings = await prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });
    const initialAccountStatus = platformSettings.requireUserApproval
      ? "PENDING"
      : "ACTIVE";

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        fullName: parsed.data.fullName,
        email: finalEmail,
        phone: normalizedPhone,
        passwordHash,
        accountStatus: initialAccountStatus,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        isPlatformAdmin: true,
        accountStatus: true,
      },
    });

    if (verifiedOtpId) {
      await prisma.emailOtp
        .update({
          where: { id: verifiedOtpId },
          data: { usedAt: new Date() },
        })
        .catch(() => {});
    }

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
            ministryTitle: "Pending Approval",
            memberStatus: "PENDING_APPROVAL",
            ageGroup: parsed.data.ageGroup || "ADULT",
            invitedByMembershipId: verifiedInviterId,
            qrToken: generateMemberQrToken(church.slug),
          },
        });
      }
    }

    // Notify Platform Super Admin via Direct Gmail every time a new user signs up!
    await notifySuperAdminNewUser({
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      churchSlug: parsed.data.churchSlug || null,
      accountStatus: user.accountStatus,
    }).catch(() => {});

    if (user.accountStatus === "PENDING") {
      return NextResponse.json(
        {
          user,
          pendingApproval: true,
          message:
            "Account created! Your account is awaiting Platform Admin approval. You will be able to sign in once approved.",
        },
        { status: 201 }
      );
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

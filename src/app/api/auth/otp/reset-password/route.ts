import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { hashOtpCode } from "@/lib/mailer";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";
import {
  isEmailIdentifier,
  normalizePhoneNumber,
  phoneLookupVariants,
} from "@/lib/sms";

const resetSchema = z.object({
  identifier: z.string().trim().min(3).optional(),
  email: z.string().trim().min(3).optional(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter the 6-digit OTP code"),
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters")
    .max(100),
});

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    const gate = checkRateLimit(`otp-verify:${ip}`, 10, 15 * 60 * 1000);
    if (!gate.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait and try again." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = resetSchema.safeParse(body);
    const rawIdentifier = (
      parsed.success ? parsed.data.identifier || parsed.data.email || "" : ""
    ).trim();

    if (!parsed.success || !rawIdentifier) {
      return NextResponse.json(
        {
          error:
            (!parsed.success && parsed.error.issues[0]?.message) ||
            "Valid email or mobile number and 6-digit OTP are required.",
        },
        { status: 400 }
      );
    }

    const isEmail = isEmailIdentifier(rawIdentifier);
    const targetKey = isEmail
      ? rawIdentifier.toLowerCase()
      : normalizePhoneNumber(rawIdentifier);

    if (!targetKey) {
      return NextResponse.json(
        { error: "Invalid email or mobile number." },
        { status: 400 }
      );
    }

    const latestOtp = await prisma.emailOtp.findFirst({
      where: {
        email: targetKey,
        purpose: "PASSWORD_RESET",
        usedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!latestOtp || latestOtp.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "OTP code is invalid or expired. Please request a new code." },
        { status: 400 }
      );
    }

    if (latestOtp.attempts >= 5) {
      await prisma.emailOtp.update({
        where: { id: latestOtp.id },
        data: { usedAt: new Date() },
      });
      return NextResponse.json(
        { error: "Too many wrong attempts. Please request a new OTP code." },
        { status: 400 }
      );
    }

    const candidateHash = await hashOtpCode(targetKey, parsed.data.code);
    if (candidateHash !== latestOtp.codeHash) {
      await prisma.emailOtp.update({
        where: { id: latestOtp.id },
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json(
        { error: "Incorrect 6-digit OTP code. Please double-check your message." },
        { status: 400 }
      );
    }

    const user = isEmail
      ? await prisma.user.findUnique({
          where: { email: targetKey },
          select: { id: true },
        })
      : await prisma.user.findFirst({
          where: { phone: { in: phoneLookupVariants(targetKey) } },
          select: { id: true },
        });

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const newHash = await hashPassword(parsed.data.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      prisma.emailOtp.update({
        where: { id: latestOtp.id },
        data: { usedAt: new Date() },
      }),
      prisma.session.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    resetRateLimit(`login:${targetKey}`);

    return NextResponse.json({
      ok: true,
      message:
        "Password reset successful! You can now sign in with your new password.",
    });
  } catch (error) {
    console.error("OTP password reset error:", error);
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}

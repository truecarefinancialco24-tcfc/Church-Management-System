import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  generateSixDigitOtp,
  getMailerStatus,
  hashOtpCode,
  sendOtpEmail,
} from "@/lib/mailer";

const requestOtpSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
});

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    const ipGate = checkRateLimit(`otp-req-ip:${ip}`, 10, 15 * 60 * 1000);
    if (!ipGate.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests. Please wait ${Math.ceil(
            ipGate.retryAfterSec / 60
          )} minute(s) before trying again.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email address" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const emailGate = checkRateLimit(`otp-req-email:${email}`, 5, 15 * 60 * 1000);
    if (!emailGate.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests for this email. Please wait ${Math.ceil(
            emailGate.retryAfterSec / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    const mailer = getMailerStatus();
    if (!mailer.configured) {
      return NextResponse.json(
        {
          error:
            "Email OTP is not active yet because GMAIL_WEBHOOK_URL has not been configured in Cloudflare Secrets.",
        },
        { status: 503 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    });

    // Do not leak whether an account exists, unless sending fails for an existing account
    if (!user) {
      return NextResponse.json({
        ok: true,
        message:
          "If an account exists for that email, a 6-digit OTP code has been sent (valid for 10 minutes).",
      });
    }

    // Invalidate any previous unused reset codes for this email
    await prisma.emailOtp.updateMany({
      where: {
        email,
        purpose: "PASSWORD_RESET",
        usedAt: null,
      },
      data: { usedAt: new Date() },
    });

    const code = generateSixDigitOtp();
    const codeHash = await hashOtpCode(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.emailOtp.create({
      data: {
        email,
        codeHash,
        purpose: "PASSWORD_RESET",
        expiresAt,
      },
    });

    const result = await sendOtpEmail({
      toEmail: email,
      code,
      purpose: "PASSWORD_RESET",
    });

    if (!result.sent) {
      console.error("Failed to dispatch OTP email:", result.error);
      return NextResponse.json(
        {
          error:
            "Could not deliver OTP email right now. Please check your Direct Gmail Apps Script setup or try again.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email, a 6-digit OTP code has been sent (valid for 10 minutes).",
    });
  } catch (error) {
    console.error("OTP request error:", error);
    return NextResponse.json(
      { error: "Failed to process OTP request." },
      { status: 500 }
    );
  }
}

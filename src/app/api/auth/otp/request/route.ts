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
import { formatDisplayEmail } from "@/lib/format";
import {
  formatDisplayPhone,
  getSmsStatus,
  isEmailIdentifier,
  maskEmailAddress,
  normalizePhoneNumber,
  phoneLookupVariants,
  sendOtpSms,
} from "@/lib/sms";

const requestOtpSchema = z.object({
  identifier: z.string().trim().min(3).optional(),
  email: z.string().trim().min(3).optional(),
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
    const rawIdentifier = (
      parsed.success ? parsed.data.identifier || parsed.data.email || "" : ""
    ).trim();

    if (!parsed.success || !rawIdentifier) {
      return NextResponse.json(
        { error: "Please enter your registered email address or mobile number." },
        { status: 400 }
      );
    }

    const isEmail = isEmailIdentifier(rawIdentifier);

    if (isEmail) {
      const email = rawIdentifier.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: "Please enter a valid email address." },
          { status: 400 }
        );
      }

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

      if (!user) {
        return NextResponse.json({
          ok: true,
          channel: "EMAIL",
          message:
            "If an account exists for that email, a 6-digit OTP code has been sent (valid for 10 minutes).",
        });
      }

      await prisma.emailOtp.updateMany({
        where: { email, purpose: "PASSWORD_RESET", usedAt: null },
        data: { usedAt: new Date() },
      });

      const code = generateSixDigitOtp();
      const codeHash = await hashOtpCode(email, code);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await prisma.emailOtp.create({
        data: { email, codeHash, purpose: "PASSWORD_RESET", expiresAt },
      });

      const result = await sendOtpEmail({
        toEmail: email,
        code,
        purpose: "PASSWORD_RESET",
      });

      if (!result.sent) {
        return NextResponse.json(
          {
            error:
              "Could not deliver OTP email right now. Please check your Direct Gmail setup or try again.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        channel: "EMAIL",
        message:
          "If an account exists for that email, a 6-digit OTP code has been sent (valid for 10 minutes).",
      });
    }

    // PHONE NUMBER PASSWORD RESET
    const normalizedPhone = normalizePhoneNumber(rawIdentifier);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid email address or Philippine mobile number (e.g., 09XX-XXX-XXXX).",
        },
        { status: 400 }
      );
    }

    const phoneGate = checkRateLimit(
      `otp-req-phone:${normalizedPhone}`,
      5,
      15 * 60 * 1000
    );
    if (!phoneGate.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests for this number. Please wait ${Math.ceil(
            phoneGate.retryAfterSec / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findFirst({
      where: { phone: { in: phoneLookupVariants(normalizedPhone) } },
      select: { id: true, email: true, phone: true },
    });

    const sms = getSmsStatus();
    const mailer = getMailerStatus();

    if (!user) {
      if (!sms.configured) {
        return NextResponse.json(
          {
            error:
              "SMS OTP Gateway is not connected yet. Try entering your registered Email address instead.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json({
        ok: true,
        channel: "PHONE",
        message:
          "If an account exists for that mobile number, a 6-digit SMS OTP code has been sent (valid for 10 minutes).",
      });
    }

    // 1. Send via SMS if SMS Gateway is configured
    if (sms.configured) {
      await prisma.emailOtp.updateMany({
        where: { email: normalizedPhone, purpose: "PASSWORD_RESET", usedAt: null },
        data: { usedAt: new Date() },
      });

      const code = generateSixDigitOtp();
      const codeHash = await hashOtpCode(normalizedPhone, code);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await prisma.emailOtp.create({
        data: {
          email: normalizedPhone,
          codeHash,
          purpose: "PASSWORD_RESET",
          expiresAt,
        },
      });

      const sent = await sendOtpSms({
        toPhone: normalizedPhone,
        code,
        purpose: "PASSWORD_RESET",
      });

      if (!sent.sent) {
        return NextResponse.json(
          { error: sent.error || "Could not deliver SMS OTP right now." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        channel: "PHONE",
        message: `6-digit SMS OTP sent to ${formatDisplayPhone(
          normalizedPhone
        )} (valid for 10 minutes).`,
      });
    }

    // 2. Fallback: If user also has a real linked email & Direct Gmail is active
    const realEmail = formatDisplayEmail(user.email);
    if (realEmail && mailer.configured) {
      await prisma.emailOtp.updateMany({
        where: { email: normalizedPhone, purpose: "PASSWORD_RESET", usedAt: null },
        data: { usedAt: new Date() },
      });

      const code = generateSixDigitOtp();
      const codeHash = await hashOtpCode(normalizedPhone, code);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await prisma.emailOtp.create({
        data: {
          email: normalizedPhone,
          codeHash,
          purpose: "PASSWORD_RESET",
          expiresAt,
        },
      });

      const sent = await sendOtpEmail({
        toEmail: realEmail,
        code,
        purpose: "PASSWORD_RESET",
      });

      if (sent.sent) {
        return NextResponse.json({
          ok: true,
          channel: "EMAIL_FALLBACK",
          message: `SMS Gateway is not connected yet, so we sent your 6-digit OTP to your linked email (${maskEmailAddress(
            realEmail
          )})!`,
        });
      }
    }

    return NextResponse.json(
      {
        error:
          "SMS OTP Gateway is not connected yet and this phone account has no linked email. Please ask your Church Admin / Platform Admin to connect Semaphore SMS or SMS Webhook.",
      },
      { status: 503 }
    );
  } catch (error) {
    console.error("OTP request error:", error);
    return NextResponse.json(
      { error: "Failed to process OTP request." },
      { status: 500 }
    );
  }
}

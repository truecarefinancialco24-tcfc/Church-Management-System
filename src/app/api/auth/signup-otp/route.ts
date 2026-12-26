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
import {
  formatDisplayPhone,
  getSmsStatus,
  normalizePhoneNumber,
  phoneLookupVariants,
  sendOtpSms,
} from "@/lib/sms";

const signupOtpSchema = z.object({
  channel: z.enum(["EMAIL", "PHONE"]),
  email: z.string().trim().optional(),
  phone: z.string().trim().optional(),
});

export async function GET() {
  const mailer = getMailerStatus();
  const sms = getSmsStatus();
  return NextResponse.json({
    emailConfigured: mailer.configured,
    emailProvider: mailer.provider,
    smsConfigured: sms.configured,
    smsProvider: sms.provider,
  });
}

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    const ipGate = checkRateLimit(`signup-otp-ip:${ip}`, 12, 15 * 60 * 1000);
    if (!ipGate.allowed) {
      return NextResponse.json(
        {
          error: `Too many verification requests. Please wait ${Math.ceil(
            ipGate.retryAfterSec / 60
          )} minute(s) and try again.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = signupOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please select Email or Phone verification." },
        { status: 400 }
      );
    }

    if (parsed.data.channel === "EMAIL") {
      const email = (parsed.data.email || "").trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: "Please enter a valid email address." },
          { status: 400 }
        );
      }

      const targetGate = checkRateLimit(
        `signup-otp-email:${email}`,
        5,
        15 * 60 * 1000
      );
      if (!targetGate.allowed) {
        return NextResponse.json(
          {
            error: `Too many codes sent to this email. Please wait ${Math.ceil(
              targetGate.retryAfterSec / 60
            )} minute(s).`,
          },
          { status: 429 }
        );
      }

      const existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in instead." },
          { status: 409 }
        );
      }

      const mailer = getMailerStatus();
      if (!mailer.configured) {
        return NextResponse.json(
          {
            error: "Email OTP service is not configured yet.",
            notConfigured: true,
          },
          { status: 503 }
        );
      }

      await prisma.emailOtp.updateMany({
        where: { email, purpose: "SIGNUP_EMAIL", usedAt: null },
        data: { usedAt: new Date() },
      });

      const code = generateSixDigitOtp();
      const codeHash = await hashOtpCode(email, code);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await prisma.emailOtp.create({
        data: {
          email,
          codeHash,
          purpose: "SIGNUP_EMAIL",
          expiresAt,
        },
      });

      const sent = await sendOtpEmail({
        toEmail: email,
        code,
        purpose: "VERIFY_EMAIL",
      });

      if (!sent.sent) {
        return NextResponse.json(
          {
            error:
              sent.error ||
              "Could not send verification email right now. Please try again.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        channel: "EMAIL",
        target: email,
        message: `6-digit verification code sent to ${email} (check Inbox or Spam).`,
      });
    }

    // CHANNEL: PHONE
    const normalizedPhone = normalizePhoneNumber(parsed.data.phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid mobile number (e.g., 09XX-XXX-XXXX or +639XXXXXXXXX).",
        },
        { status: 400 }
      );
    }

    const targetGate = checkRateLimit(
      `signup-otp-phone:${normalizedPhone}`,
      5,
      15 * 60 * 1000
    );
    if (!targetGate.allowed) {
      return NextResponse.json(
        {
          error: `Too many SMS codes sent to this number. Please wait ${Math.ceil(
            targetGate.retryAfterSec / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    const variants = phoneLookupVariants(normalizedPhone);
    const existingPhone = await prisma.user.findFirst({
      where: { phone: { in: variants } },
      select: { id: true },
    });
    if (existingPhone) {
      return NextResponse.json(
        {
          error:
            "An account with this mobile number already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    const sms = getSmsStatus();
    if (!sms.configured) {
      return NextResponse.json(
        {
          error:
            "SMS OTP Gateway is not connected yet. You can verify via Email instead, or create your Phone account directly.",
          smsNotConfigured: true,
        },
        { status: 503 }
      );
    }

    await prisma.emailOtp.updateMany({
      where: { email: normalizedPhone, purpose: "SIGNUP_PHONE", usedAt: null },
      data: { usedAt: new Date() },
    });

    const code = generateSixDigitOtp();
    const codeHash = await hashOtpCode(normalizedPhone, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.emailOtp.create({
      data: {
        email: normalizedPhone,
        codeHash,
        purpose: "SIGNUP_PHONE",
        expiresAt,
      },
    });

    const sent = await sendOtpSms({
      toPhone: normalizedPhone,
      code,
      purpose: "SIGNUP_PHONE",
    });

    if (!sent.sent) {
      return NextResponse.json(
        {
          error:
            sent.error ||
            "Could not send SMS verification code right now. Please try again.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      channel: "PHONE",
      target: formatDisplayPhone(normalizedPhone),
      message: `6-digit SMS verification code sent to ${formatDisplayPhone(
        normalizedPhone
      )}.`,
    });
  } catch (error) {
    console.error("Signup OTP error:", error);
    return NextResponse.json(
      { error: "Failed to send verification code." },
      { status: 500 }
    );
  }
}

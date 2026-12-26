import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";
import {
  isEmailIdentifier,
  normalizePhoneNumber,
  phoneLookupVariants,
} from "@/lib/sms";

const loginSchema = z.object({
  identifier: z.string().trim().min(3).optional(),
  email: z.string().trim().min(3).optional(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    const rawIdentifier = (
      parsed.success ? parsed.data.identifier || parsed.data.email || "" : ""
    ).trim();

    if (!parsed.success || !rawIdentifier) {
      return NextResponse.json(
        { error: "Please enter your email or mobile number and password." },
        { status: 400 }
      );
    }

    const isEmail = isEmailIdentifier(rawIdentifier);
    const normalizedKey = isEmail
      ? rawIdentifier.toLowerCase()
      : normalizePhoneNumber(rawIdentifier) || rawIdentifier.toLowerCase();

    const rateKey = `login:${normalizedKey}`;
    const limit = checkRateLimit(rateKey, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many sign-in attempts. Please wait ${Math.ceil(
            limit.retryAfterSec / 60
          )} minute(s) and try again.`,
        },
        { status: 429 }
      );
    }

    let user = null;
    if (isEmail) {
      user = await prisma.user.findUnique({
        where: { email: rawIdentifier.toLowerCase() },
      });
    } else {
      const variants = phoneLookupVariants(rawIdentifier);
      if (variants.length > 0) {
        user = await prisma.user.findFirst({
          where: { phone: { in: variants } },
        });
      }
      // If user typed something that is neither a valid email nor a valid phone format
      if (!user && !normalizePhoneNumber(rawIdentifier)) {
        return NextResponse.json(
          {
            error:
              "Please sign in using your registered Mobile Number (e.g., 09XX-XXX-XXXX) or Email address — not your display name.",
          },
          { status: 401 }
        );
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: "No account found for that email or mobile number." },
        { status: 401 }
      );
    }

    let valid = await verifyPassword(parsed.data.password, user.passwordHash);
    // Tolerate accidental leading/trailing space from mobile phone keyboards
    if (!valid && parsed.data.password !== parsed.data.password.trim()) {
      valid = await verifyPassword(
        parsed.data.password.trim(),
        user.passwordHash
      );
    }
    if (!valid) {
      return NextResponse.json(
        {
          error:
            "Incorrect password. Check capital letters or tap 'Forgot password' to reset.",
        },
        { status: 401 }
      );
    }

    if (!user.isPlatformAdmin && user.accountStatus === "BLOCKED") {
      return NextResponse.json(
        {
          error: user.statusReason
            ? `Your account has been blocked by the Platform Admin: ${user.statusReason}`
            : "Your account has been blocked by the Platform Administrator.",
        },
        { status: 403 }
      );
    }

    if (!user.isPlatformAdmin && user.accountStatus === "PENDING") {
      return NextResponse.json(
        {
          error:
            "Your account is waiting for Platform Admin approval. You will receive an email once approved.",
        },
        { status: 403 }
      );
    }

    resetRateLimit(rateKey);
    await createSession(user.id);

    // Find user's primary church so signing in from ANY phone redirects straight into their church!
    const primaryMembership = await prisma.churchMembership.findFirst({
      where: { userId: user.id },
      select: {
        role: true,
        church: { select: { slug: true, name: true } },
      },
      orderBy: { joinedAt: "desc" },
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          isPlatformAdmin: user.isPlatformAdmin,
        },
        defaultChurchSlug: primaryMembership?.church.slug ?? null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}

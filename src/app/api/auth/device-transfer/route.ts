import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, getCurrentUser } from "@/lib/auth";
import { hashOtpCode } from "@/lib/mailer";

export const dynamic = "force-dynamic";

function generateRandomHexToken(byteLen = 24): string {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * POST /api/auth/device-transfer
 * Generates a secure 1-time 10-minute Device Sign-In link/QR for the currently signed-in user
 * so they can open their account immediately on another phone without retyping passwords.
 */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Session not found. Please refresh the page or sign in again." },
        { status: 401 }
      );
    }

    const token = generateRandomHexToken(24);
    const tokenHash = await hashOtpCode("DEVICE_TRANSFER", token);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    // Expire any previous unused transfer tokens for this user
    await prisma.emailOtp.updateMany({
      where: {
        email: user.id,
        purpose: "DEVICE_TRANSFER",
        usedAt: null,
      },
      data: { usedAt: new Date() },
    });

    await prisma.emailOtp.create({
      data: {
        email: user.id,
        codeHash: tokenHash,
        purpose: "DEVICE_TRANSFER",
        expiresAt,
      },
    });

    const origin = new URL(request.url).origin;
    const transferUrl = `${origin}/api/auth/device-transfer?token=${encodeURIComponent(
      token
    )}`;

    return NextResponse.json(
      {
        ok: true,
        transferUrl,
        expiresMinutes: 10,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Create device transfer error:", error);
    return NextResponse.json(
      { error: "Could not generate QR link right now. Please try again." },
      { status: 500 }
    );
  }
}

/**
 * GET /api/auth/device-transfer?token=...
 * Consumes a 1-time Device Sign-In token, sets a fresh session cookie on the NEW phone,
 * and redirects straight into the member's church portal!
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") || "").trim();

  if (!token || token.length < 20) {
    return NextResponse.redirect(
      new URL("/auth?error=invalid_transfer", url.origin)
    );
  }

  try {
    const tokenHash = await hashOtpCode("DEVICE_TRANSFER", token);
    const record = await prisma.emailOtp.findFirst({
      where: {
        codeHash: tokenHash,
        purpose: "DEVICE_TRANSFER",
        usedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!record || record.expiresAt.getTime() < Date.now()) {
      return NextResponse.redirect(
        new URL("/auth?error=expired_transfer", url.origin)
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: record.email },
      select: {
        id: true,
        isPlatformAdmin: true,
        accountStatus: true,
      },
    });

    if (
      !user ||
      (!user.isPlatformAdmin &&
        (user.accountStatus === "BLOCKED" || user.accountStatus === "PENDING"))
    ) {
      return NextResponse.redirect(
        new URL("/auth?error=account_unavailable", url.origin)
      );
    }

    // Mark token consumed (strictly 1-time use)
    await prisma.emailOtp.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    // Create fresh session cookie on this NEW device
    await createSession(user.id);

    if (user.isPlatformAdmin) {
      return NextResponse.redirect(new URL("/super-admin", url.origin));
    }

    const primaryMembership = await prisma.churchMembership.findFirst({
      where: { userId: user.id },
      select: { church: { select: { slug: true } } },
      orderBy: { joinedAt: "desc" },
    });

    const destination = primaryMembership?.church.slug
      ? `/c/${primaryMembership.church.slug}`
      : "/";

    return NextResponse.redirect(new URL(destination, url.origin));
  } catch (error) {
    console.error("Consume device transfer error:", error);
    return NextResponse.redirect(
      new URL("/auth?error=transfer_failed", url.origin)
    );
  }
}

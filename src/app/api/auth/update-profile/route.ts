import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, verifyPassword } from "@/lib/auth";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email address is required"),
  currentPassword: z.string().min(1, "Current password is required to save changes"),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid profile details" },
        { status: 400 }
      );
    }

    const fullUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, passwordHash: true },
    });
    if (!fullUser) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const valid = await verifyPassword(
      parsed.data.currentPassword,
      fullUser.passwordHash
    );
    if (!valid) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    const nextEmail = parsed.data.email.toLowerCase();
    if (nextEmail !== fullUser.email.toLowerCase()) {
      const taken = await prisma.user.findUnique({
        where: { email: nextEmail },
        select: { id: true },
      });
      if (taken) {
        return NextResponse.json(
          { error: "That email address is already used by another account." },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        fullName: parsed.data.fullName,
        email: nextEmail,
      },
      select: { id: true, fullName: true, email: true },
    });

    return NextResponse.json({
      ok: true,
      user: updated,
      message: "Account email & name updated successfully.",
    });
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json(
      { error: "Failed to update account profile." },
      { status: 500 }
    );
  }
}

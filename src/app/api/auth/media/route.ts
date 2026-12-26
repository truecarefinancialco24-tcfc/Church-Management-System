import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";
import { normalizePhoneNumber, phoneLookupVariants } from "@/lib/sms";

const mediaAndSelfProfileSchema = z.object({
  avatarUrl: z.string().trim().max(280000).nullable().optional(),
  coverUrl: z.string().trim().max(380000).nullable().optional(),
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  churchSlug: z.string().trim().max(80).optional(),
  birthday: z.string().trim().max(20).nullable().optional(),
  address: z.string().trim().max(200).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = mediaAndSelfProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid profile update or image too large.",
        },
        { status: 400 }
      );
    }

    let nextPhone: string | null | undefined = undefined;
    if (parsed.data.phone !== undefined) {
      const raw = (parsed.data.phone || "").trim();
      if (!raw) {
        nextPhone = null;
      } else {
        const norm = normalizePhoneNumber(raw);
        if (!norm) {
          return NextResponse.json(
            { error: "Please enter a valid mobile number (e.g., 09XX-XXX-XXXX)." },
            { status: 400 }
          );
        }
        const conflict = await prisma.user.findFirst({
          where: {
            id: { not: user.id },
            phone: { in: phoneLookupVariants(norm) },
          },
          select: { id: true },
        });
        if (conflict) {
          return NextResponse.json(
            { error: "That mobile number is already used by another account." },
            { status: 409 }
          );
        }
        nextPhone = norm;
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(parsed.data.avatarUrl !== undefined
          ? { avatarUrl: parsed.data.avatarUrl }
          : {}),
        ...(parsed.data.coverUrl !== undefined
          ? { coverUrl: parsed.data.coverUrl }
          : {}),
        ...(parsed.data.fullName !== undefined
          ? { fullName: parsed.data.fullName }
          : {}),
        ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        coverUrl: true,
      },
    });

    // If churchSlug provided and birthday/address edited, update member's own church record
    if (
      parsed.data.churchSlug &&
      (parsed.data.birthday !== undefined || parsed.data.address !== undefined)
    ) {
      const church = await getChurchBySlug(parsed.data.churchSlug);
      if (church) {
        const membership = await getChurchMembership(church.id, user.id);
        if (membership) {
          await prisma.churchMembership.update({
            where: { id: membership.id },
            data: {
              ...(parsed.data.birthday !== undefined
                ? { birthday: parsed.data.birthday || null }
                : {}),
              ...(parsed.data.address !== undefined
                ? { address: parsed.data.address || null }
                : {}),
            },
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      user: updated,
      birthday: parsed.data.birthday,
      address: parsed.data.address,
    });
  } catch (error) {
    console.error("Update user media/profile error:", error);
    return NextResponse.json(
      { error: "Failed to save your profile changes." },
      { status: 500 }
    );
  }
}

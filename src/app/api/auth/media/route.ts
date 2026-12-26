import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const mediaSchema = z.object({
  avatarUrl: z.string().trim().max(280000).nullable().optional(),
  coverUrl: z.string().trim().max(380000).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = mediaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Image is too large. Please pick a smaller photo." },
        { status: 400 }
      );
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
      },
      select: {
        id: true,
        avatarUrl: true,
        coverUrl: true,
      },
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (error) {
    console.error("Update user media error:", error);
    return NextResponse.json(
      { error: "Failed to save profile/cover photo." },
      { status: 500 }
    );
  }
}

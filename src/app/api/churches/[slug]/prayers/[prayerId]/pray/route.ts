import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug } from "@/lib/tenant";

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string; prayerId: string }> }
) {
  const { slug, prayerId } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to click I Prayed." }, { status: 401 });
  }

  const prayer = await prisma.prayerRequest.findFirst({
    where: { id: prayerId, churchId: church.id },
  });
  if (!prayer) {
    return NextResponse.json({ error: "Prayer request not found." }, { status: 404 });
  }

  const existing = await prisma.prayerInteraction.findUnique({
    where: {
      prayerRequestId_userId: {
        prayerRequestId: prayer.id,
        userId: user.id,
      },
    },
  });

  if (existing) {
    await prisma.$transaction([
      prisma.prayerInteraction.delete({ where: { id: existing.id } }),
      prisma.prayerRequest.update({
        where: { id: prayer.id },
        data: { prayedCount: Math.max(0, prayer.prayedCount - 1) },
      }),
    ]);
    return NextResponse.json({ hasPrayed: false, prayedCount: Math.max(0, prayer.prayedCount - 1) });
  } else {
    await prisma.$transaction([
      prisma.prayerInteraction.create({
        data: {
          prayerRequestId: prayer.id,
          userId: user.id,
        },
      }),
      prisma.prayerRequest.update({
        where: { id: prayer.id },
        data: { prayedCount: prayer.prayedCount + 1 },
      }),
    ]);
    return NextResponse.json({ hasPrayed: true, prayedCount: prayer.prayedCount + 1 });
  }
}

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null, memberships: [] });
  }

  const memberships = await prisma.churchMembership.findMany({
    where: { userId: user.id },
    include: {
      church: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          primaryColor: true,
          city: true,
          isVerified: true,
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  return NextResponse.json({ user, memberships });
}

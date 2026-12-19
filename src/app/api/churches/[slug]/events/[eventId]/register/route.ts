import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getChurchBySlug, getChurchMembership } from "@/lib/tenant";

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string; eventId: string }> }
) {
  const { slug, eventId } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in to register." }, { status: 401 });
  }

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership) {
    return NextResponse.json(
      { error: "Please join this church first to register for events." },
      { status: 403 }
    );
  }

  const event = await prisma.churchEvent.findFirst({
    where: { id: eventId, churchId: church.id },
  });
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const existing = await prisma.eventRegistration.findUnique({
    where: {
      eventId_membershipId: {
        eventId: event.id,
        membershipId: membership.id,
      },
    },
  });

  if (existing) {
    await prisma.eventRegistration.delete({ where: { id: existing.id } });
    const count = await prisma.eventRegistration.count({ where: { eventId: event.id } });
    return NextResponse.json({ registered: false, count });
  } else {
    await prisma.eventRegistration.create({
      data: {
        churchId: church.id,
        eventId: event.id,
        membershipId: membership.id,
      },
    });
    const count = await prisma.eventRegistration.count({ where: { eventId: event.id } });
    return NextResponse.json({ registered: true, count });
  }
}

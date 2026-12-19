import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { parseCustomModules } from "@/lib/custom-modules";

const bookingSchema = z.object({
  requesterName: z.string().trim().min(2, "Your name is required").max(120),
  contactInfo: z.string().trim().max(120).optional(),
  bookingType: z
    .enum(["COUNSELING", "BAPTISM", "HOUSE_BLESSING", "DEDICATION", "WEDDING"])
    .default("COUNSELING"),
  preferredDate: z.string().trim().min(4, "Preferred date is required").max(40),
  notes: z.string().trim().max(800).optional(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "DECLINED"]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const modules = parseCustomModules(church.customModules);
  if (!modules.pastoralBooking) {
    return NextResponse.json(
      { error: "Pastoral Care Booking add-on is not enabled for this church." },
      { status: 403 }
    );
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ bookings: [] });

  const membership = await getChurchMembership(church.id, user.id);
  const isLeader = canAccessAdmin(membership?.role);

  const bookings = await prisma.pastoralBooking.findMany({
    where: isLeader
      ? { churchId: church.id }
      : { churchId: church.id, requesterName: user.fullName },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ bookings });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const modules = parseCustomModules(church.customModules);
    if (!modules.pastoralBooking) {
      return NextResponse.json(
        { error: "Pastoral Care Booking add-on is not enabled for this church." },
        { status: 403 }
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to request a pastoral appointment." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = bookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking details" },
        { status: 400 }
      );
    }

    const booking = await prisma.pastoralBooking.create({
      data: {
        churchId: church.id,
        requesterName: parsed.data.requesterName || user.fullName,
        contactInfo: parsed.data.contactInfo || user.phone || user.email,
        bookingType: parsed.data.bookingType,
        preferredDate: parsed.data.preferredDate,
        notes: parsed.data.notes || null,
      },
    });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    console.error("Create pastoral booking error:", error);
    return NextResponse.json(
      { error: "Failed to submit booking request." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getChurchMembership(church.id, user.id);
  if (!canAccessAdmin(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid booking status" }, { status: 400 });
  }

  const existing = await prisma.pastoralBooking.findFirst({
    where: { id: parsed.data.id, churchId: church.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const updated = await prisma.pastoralBooking.update({
    where: { id: existing.id },
    data: { status: parsed.data.status },
  });

  return NextResponse.json({ booking: updated });
}

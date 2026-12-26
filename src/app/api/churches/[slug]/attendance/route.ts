import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";

const recordSchema = z.object({
  membershipId: z.string().min(1),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  serviceType: z
    .enum([
      "SUNDAY",
      "MIDWEEK",
      "YOUTH",
      "KIDS",
      "WOMEN",
      "MEN",
      "PRAYER",
      "LIFE_GROUP",
    ])
    .default("SUNDAY"),
  status: z.enum(["PRESENT", "LATE", "ABSENT"]),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const actor = await getChurchMembership(church.id, user.id);
  if (!actor) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const serviceDate =
    searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const serviceType = searchParams.get("type") || "SUNDAY";

  const records = await prisma.attendanceRecord.findMany({
    where: {
      churchId: church.id,
      serviceDate,
      ...(serviceType !== "ALL" ? { serviceType } : {}),
    },
  });

  return NextResponse.json({ records, serviceDate, serviceType });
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

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actor = await getChurchMembership(church.id, user.id);
    const canMonitor = Boolean(
      actor &&
        (actor.role === "OWNER" ||
          actor.role === "ADMIN" ||
          actor.canTrackAttendance)
    );
    if (!canMonitor) {
      return NextResponse.json(
        {
          error:
            "Only the Pastor or Pastor-assigned Attendance Monitors can mark attendance.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = recordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid attendance input" },
        { status: 400 }
      );
    }

    const targetMem = await prisma.churchMembership.findFirst({
      where: { id: parsed.data.membershipId, churchId: church.id },
    });
    if (!targetMem) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const record = await prisma.attendanceRecord.upsert({
      where: {
        churchId_membershipId_serviceDate_serviceType: {
          churchId: church.id,
          membershipId: targetMem.id,
          serviceDate: parsed.data.serviceDate,
          serviceType: parsed.data.serviceType,
        },
      },
      update: { status: parsed.data.status },
      create: {
        churchId: church.id,
        membershipId: targetMem.id,
        serviceDate: parsed.data.serviceDate,
        serviceType: parsed.data.serviceType,
        status: parsed.data.status,
      },
    });

    return NextResponse.json({ record });
  } catch (error) {
    console.error("Attendance error:", error);
    return NextResponse.json(
      { error: "Failed to save attendance." },
      { status: 500 }
    );
  }
}

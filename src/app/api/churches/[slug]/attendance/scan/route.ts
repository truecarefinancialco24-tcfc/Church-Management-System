import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { getPlan } from "@/lib/plans";

const scanSchema = z.object({
  qrPayload: z.string().trim().min(3, "Invalid QR code"),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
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
});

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
            "Only the Pastor or Pastor-assigned Attendance Monitors can scan attendance QR codes.",
        },
        { status: 403 }
      );
    }

    const plan = getPlan(church.planTier);
    if (!plan.features.attendance) {
      return NextResponse.json(
        {
          error:
            "QR Attendance Scanning requires the Advance or Pro plan. Upgrade in Plan & Upgrade.",
          upgradeRequired: true,
        },
        { status: 402 }
      );
    }

    const body = await request.json();
    const parsed = scanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid QR payload" },
        { status: 400 }
      );
    }

    // Parse "CHURCHONE-MEMBER:<slug>:<token>" OR direct "<token>"
    const raw = parsed.data.qrPayload.trim();
    let token = raw;
    if (raw.startsWith("CHURCHONE-MEMBER:")) {
      const parts = raw.split(":");
      const qrSlug = parts[1];
      const qrToken = parts[2];
      if (qrSlug && qrSlug !== church.slug) {
        return NextResponse.json(
          {
            error: `This QR Member Pass belongs to another church (/c/${qrSlug}), not ${church.name}.`,
          },
          { status: 400 }
        );
      }
      if (qrToken) token = qrToken.trim();
    }

    const member = await prisma.churchMembership.findFirst({
      where: {
        churchId: church.id,
        qrToken: token,
      },
      include: {
        user: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    if (!member) {
      return NextResponse.json(
        { error: `No member found in ${church.name} with QR token "${token}".` },
        { status: 404 }
      );
    }

    const record = await prisma.attendanceRecord.upsert({
      where: {
        churchId_membershipId_serviceDate_serviceType: {
          churchId: church.id,
          membershipId: member.id,
          serviceDate: parsed.data.serviceDate,
          serviceType: parsed.data.serviceType,
        },
      },
      update: { status: "PRESENT" },
      create: {
        churchId: church.id,
        membershipId: member.id,
        serviceDate: parsed.data.serviceDate,
        serviceType: parsed.data.serviceType,
        status: "PRESENT",
      },
    });

    return NextResponse.json({
      record: {
        membershipId: record.membershipId,
        serviceDate: record.serviceDate,
        serviceType: record.serviceType,
        status: record.status,
      },
      member: {
        id: member.id,
        fullName: member.user.fullName,
        ageGroup: member.ageGroup,
        qrToken: member.qrToken,
      },
    });
  } catch (error) {
    console.error("QR attendance scan error:", error);
    return NextResponse.json(
      { error: "Failed to process QR check-in." },
      { status: 500 }
    );
  }
}

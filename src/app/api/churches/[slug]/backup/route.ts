import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageChurch,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";
import { getMailerStatus, sendChurchBackupEmail } from "@/lib/mailer";

const emailBackupSchema = z.object({
  toEmail: z.string().trim().email("Please enter a valid email address").optional(),
});

async function collectChurchBackupData(churchId: string) {
  const [
    church,
    members,
    lifeGroups,
    attendance,
    events,
    channels,
    funds,
    donations,
    expenses,
    announcements,
    devotionals,
    sermons,
    bookings,
  ] = await Promise.all([
    prisma.church.findUnique({ where: { id: churchId } }),
    prisma.churchMembership.findMany({
      where: { churchId },
      include: {
        user: { select: { fullName: true, email: true, phone: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.lifeGroup.findMany({ where: { churchId }, orderBy: { createdAt: "asc" } }),
    prisma.attendanceRecord.findMany({
      where: { churchId },
      orderBy: { serviceDate: "desc" },
    }),
    prisma.churchEvent.findMany({ where: { churchId }, orderBy: { startAt: "desc" } }),
    prisma.givingChannel.findMany({ where: { churchId } }),
    prisma.givingFund.findMany({ where: { churchId } }),
    prisma.donation.findMany({
      where: { churchId },
      include: {
        fund: { select: { name: true } },
        channel: { select: { label: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.expense.findMany({
      where: { churchId },
      orderBy: { expenseDate: "desc" },
    }),
    prisma.announcement.findMany({
      where: { churchId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.devotional.findMany({
      where: { churchId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.churchSermon.findMany({
      where: { churchId },
      orderBy: { preachedAt: "desc" },
    }),
    prisma.pastoralBooking.findMany({
      where: { churchId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const verifiedIncome = donations
    .filter((d) => d.status === "VERIFIED")
    .reduce((sum, d) => sum + d.amount, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  return {
    exportedAt: new Date().toISOString(),
    church,
    summary: {
      totalMembers: members.length,
      totalLifeGroups: lifeGroups.length,
      totalEvents: events.length,
      totalAttendanceRecords: attendance.length,
      verifiedIncome,
      totalExpenses,
      netBalance: verifiedIncome - totalExpenses,
    },
    members: members.map((m) => ({
      fullName: m.user.fullName,
      email: m.user.email,
      phone: m.user.phone,
      role: m.role,
      memberStatus: m.memberStatus,
      ageGroup: m.ageGroup,
      ministryTeam: m.ministryTeam,
      discipleshipStage: m.discipleshipStage,
      joinedAt: m.joinedAt.toISOString(),
    })),
    lifeGroups,
    attendance,
    events,
    givingChannels: channels,
    givingFunds: funds,
    donations: donations.map((d) => ({
      id: d.id,
      donorName: d.donorName,
      amount: d.amount,
      currency: d.currency,
      fundName: d.fund.name,
      channelLabel: d.channel.label,
      referenceNo: d.referenceNo,
      status: d.status,
      receiptNo: d.receiptNo,
      createdAt: d.createdAt.toISOString(),
    })),
    expenses,
    announcements,
    devotionals,
    sermons,
    bookings,
  };
}

export async function GET(
  _request: Request,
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

  const membership = await getChurchMembership(church.id, user.id);
  if (!user.isPlatformAdmin && !canManageChurch(membership?.role)) {
    return NextResponse.json(
      { error: "Only Senior Pastors, Church Admins, or Platform Admin can export church backups." },
      { status: 403 }
    );
  }

  const backup = await collectChurchBackupData(church.id);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const json = JSON.stringify(backup, null, 2);

  return new NextResponse(json, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${church.slug}-church-backup-${dateStamp}.json"`,
    },
  });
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

    const membership = await getChurchMembership(church.id, user.id);
    if (!user.isPlatformAdmin && !canManageChurch(membership?.role)) {
      return NextResponse.json(
        { error: "Only Senior Pastors, Church Admins, or Platform Admin can email church backups." },
        { status: 403 }
      );
    }

    if (!getMailerStatus().configured) {
      return NextResponse.json(
        { error: "Email service is not configured yet." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = emailBackupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email address" },
        { status: 400 }
      );
    }

    const targetEmail =
      parsed.data.toEmail || church.contactEmail || user.email;
    const backup = await collectChurchBackupData(church.id);

    const res = await sendChurchBackupEmail({
      toEmail: targetEmail,
      churchName: church.name,
      slug: church.slug,
      city: church.city,
      planTier: church.planTier,
      summary: backup.summary,
      memberRows: backup.members.map((m) => ({
        fullName: m.fullName,
        email: m.email,
        phone: m.phone,
        role: m.role,
        memberStatus: m.memberStatus,
      })),
      recentDonations: backup.donations.map((d) => ({
        donorName: d.donorName,
        amount: d.amount,
        fundName: d.fundName,
        status: d.status,
        createdAt: d.createdAt,
      })),
    });

    if (!res.sent) {
      return NextResponse.json(
        { error: res.error || "Could not send backup email." },
        { status: 502 }
      );
    }

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "BACKUP_EMAILED",
      entityType: "Church",
      entityId: church.id,
      details: `Sent church report & backup email to ${targetEmail}`,
    });

    return NextResponse.json({
      ok: true,
      toEmail: targetEmail,
      message: `Church backup & report sent to ${targetEmail}! You can save/archive it in Gmail or Google Drive.`,
    });
  } catch (error) {
    console.error("Email backup error:", error);
    return NextResponse.json(
      { error: "Failed to email church backup." },
      { status: 500 }
    );
  }
}

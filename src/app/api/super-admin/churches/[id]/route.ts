import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/tenant";
import { parseCustomModules, serializeCustomModules } from "@/lib/custom-modules";
import { getMailerStatus, sendChurchBackupEmail } from "@/lib/mailer";

const adminChurchPatchSchema = z.object({
  isVerified: z.boolean().optional(),
  planTier: z.enum(["BASIC", "ADVANCE", "PRO"]).optional(),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).optional(),
  accountStatus: z.enum(["ACTIVE", "FROZEN", "ARCHIVED"]).optional(),
  statusReason: z.string().trim().max(300).nullable().optional(),
  customModules: z
    .object({
      sermonsHub: z.boolean().optional(),
      pastoralBooking: z.boolean().optional(),
      privateDirectory: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = adminChurchPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
    }

    const church = await prisma.church.findUnique({ where: { id } });
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const nextTier = parsed.data.planTier ?? church.planTier;
    const nextCycle =
      nextTier === "BASIC"
        ? "MONTHLY"
        : parsed.data.billingCycle ?? church.billingCycle;

    const nextModules = parsed.data.customModules
      ? serializeCustomModules({
          ...parseCustomModules(church.customModules),
          ...parsed.data.customModules,
        })
      : undefined;

    const updated = await prisma.church.update({
      where: { id: church.id },
      data: {
        ...(parsed.data.isVerified !== undefined
          ? { isVerified: parsed.data.isVerified }
          : {}),
        ...(parsed.data.accountStatus !== undefined
          ? {
              accountStatus: parsed.data.accountStatus,
              statusReason:
                parsed.data.accountStatus === "ACTIVE"
                  ? null
                  : parsed.data.statusReason ?? church.statusReason,
            }
          : parsed.data.statusReason !== undefined
            ? { statusReason: parsed.data.statusReason }
            : {}),
        ...(nextModules !== undefined ? { customModules: nextModules } : {}),
        ...(parsed.data.planTier !== undefined
          ? {
              planTier: nextTier,
              billingCycle: nextCycle,
              lastReminderStage: null,
              lastReminderSentAt: null,
              planExpiresAt:
                nextTier === "BASIC"
                  ? new Date(Date.now() + 180 * 86400000)
                  : new Date(
                      Date.now() + (nextCycle === "YEARLY" ? 365 : 30) * 86400000
                    ),
            }
          : {}),
      },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "PLATFORM_ADMIN_UPDATED_CHURCH",
      entityType: "Church",
      entityId: church.id,
      details: `Super Admin updated church (Status: ${updated.accountStatus}, Verified: ${updated.isVerified}, Plan: ${updated.planTier}/${updated.billingCycle}, Add-Ons: ${updated.customModules})`,
    });

    return NextResponse.json({ church: updated });
  } catch (error) {
    console.error("Super admin church patch error:", error);
    return NextResponse.json(
      { error: "Failed to update church." },
      { status: 500 }
    );
  }
}

const deleteChurchSchema = z.object({
  confirmSlug: z.string().trim().min(1),
  sendFinalBackup: z.boolean().optional(),
});

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = deleteChurchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please confirm the church slug before deleting." },
        { status: 400 }
      );
    }

    const church = await prisma.church.findUnique({
      where: { id },
      include: {
        memberships: {
          include: {
            user: { select: { fullName: true, email: true, phone: true } },
          },
        },
        donations: {
          include: { fund: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        },
        expenses: true,
        _count: {
          select: {
            lifeGroups: true,
            events: true,
            attendanceRecords: true,
          },
        },
      },
    });

    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    if (parsed.data.confirmSlug.toLowerCase() !== church.slug.toLowerCase()) {
      return NextResponse.json(
        { error: `Confirmation slug did not match "${church.slug}".` },
        { status: 400 }
      );
    }

    let backupSentTo: string | null = null;
    if (parsed.data.sendFinalBackup && getMailerStatus().configured) {
      const ownerEmail = church.memberships.find((m) => m.role === "OWNER")?.user.email;
      const targetEmail = church.contactEmail || ownerEmail;
      if (targetEmail) {
        const verifiedIncome = church.donations
          .filter((d) => d.status === "VERIFIED")
          .reduce((s, d) => s + d.amount, 0);
        const totalExpenses = church.expenses.reduce((s, e) => s + e.amount, 0);

        const res = await sendChurchBackupEmail({
          toEmail: targetEmail,
          churchName: church.name,
          slug: church.slug,
          city: church.city,
          planTier: church.planTier,
          summary: {
            totalMembers: church.memberships.length,
            totalLifeGroups: church._count.lifeGroups,
            totalEvents: church._count.events,
            totalAttendanceRecords: church._count.attendanceRecords,
            verifiedIncome,
            totalExpenses,
            netBalance: verifiedIncome - totalExpenses,
          },
          memberRows: church.memberships.map((m) => ({
            fullName: m.user.fullName,
            email: m.user.email,
            phone: m.user.phone,
            role: m.role,
            memberStatus: m.memberStatus,
          })),
          recentDonations: church.donations.map((d) => ({
            donorName: d.donorName,
            amount: d.amount,
            fundName: d.fund.name,
            status: d.status,
            createdAt: d.createdAt.toISOString(),
          })),
          isFinalBeforeDelete: true,
        });
        if (res.sent) backupSentTo = targetEmail;
      }
    }

    // Cascade deletes all church-scoped records cleanly while preserving user accounts
    await prisma.church.delete({ where: { id: church.id } });

    return NextResponse.json({
      ok: true,
      deletedId: church.id,
      deletedName: church.name,
      backupSentTo,
      message: backupSentTo
        ? `Deleted "${church.name}" and emailed final backup archive to ${backupSentTo}.`
        : `Permanently deleted "${church.name}" and all of its church records.`,
    });
  } catch (error) {
    console.error("Super admin church delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete church." },
      { status: 500 }
    );
  }
}

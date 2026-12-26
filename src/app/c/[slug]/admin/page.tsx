import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  canManageChurch,
  canManageFinance,
  canManageRoles,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { getSubscriptionLifecycle } from "@/lib/plans";
import { ChurchAdminClient } from "@/components/ChurchAdminClient";

export const dynamic = "force-dynamic";

export default async function ChurchAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const church = await getChurchBySlug(slug);
  if (!church) notFound();

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/auth?next=/c/${slug}/admin`);
  }

  const membership = await getChurchMembership(church.id, user.id);
  if (!membership || membership.memberStatus === "PENDING_APPROVAL") {
    redirect(`/c/${slug}`);
  }

  // Enforce Frozen / Archived & Option A Full Lock on Admin settings page too
  const lifecycle = getSubscriptionLifecycle(church.planExpiresAt);
  if (
    (church.accountStatus !== "ACTIVE" || lifecycle.isLocked) &&
    !user.isPlatformAdmin
  ) {
    redirect(`/c/${slug}`);
  }

  const isFinance = canManageFinance(membership.role);
  // STRICT: Only the Senior Pastor (OWNER) can edit Church Settings & Branding!
  const isOwner = membership.role === "OWNER";
  const isChurchManager = isOwner;

  const [
    members,
    channels,
    funds,
    donations,
    events,
    announcementCount,
    prayerCount,
    auditLogs,
  ] = await Promise.all([
    prisma.churchMembership.findMany({
      where: { churchId: church.id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.givingChannel.findMany({
      where: { churchId: church.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.givingFund.findMany({
      where: { churchId: church.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    isFinance
      ? prisma.donation.findMany({
          where: { churchId: church.id },
          include: {
            fund: { select: { id: true, name: true } },
            channel: { select: { id: true, label: true, provider: true } },
            verifiedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    prisma.churchEvent.findMany({
      where: { churchId: church.id },
      orderBy: { startAt: "asc" },
    }),
    prisma.announcement.count({ where: { churchId: church.id } }),
    prisma.prayerRequest.count({ where: { churchId: church.id } }),
    isChurchManager || isFinance
      ? prisma.auditLog.findMany({
          where: { churchId: church.id },
          include: { actor: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: "desc" },
          take: 30,
        })
      : Promise.resolve([]),
  ]);

  return (
    <ChurchAdminClient
      church={{
        id: church.id,
        name: church.name,
        slug: church.slug,
        tagline: church.tagline,
        description: church.description,
        vision: church.vision,
        mission: church.mission,
        churchGoal: church.churchGoal,
        coreValues: church.coreValues,
        logoUrl: church.logoUrl,
        bannerUrl: church.bannerUrl,
        primaryColor: church.primaryColor,
        accentColor: church.accentColor,
        address: church.address,
        city: church.city,
        serviceSchedule: church.serviceSchedule,
        contactEmail: church.contactEmail,
        contactPhone: church.contactPhone,
        isVerified: church.isVerified,
      }}
      currentUser={{
        id: user.id,
        fullName: user.fullName,
        role: membership.role,
      }}
      permissions={{
        canManageChurch: isChurchManager,
        canManageFinance: isFinance,
        canManageRoles: canManageRoles(membership.role),
      }}
      stats={{
        memberCount: members.length,
        announcementCount,
        prayerCount,
      }}
      initialMembers={members.map((m) => ({
        id: m.id,
        userId: m.userId,
        fullName: m.user.fullName,
        email: m.user.email,
        phone: m.user.phone,
        role: m.role,
        memberStatus: m.memberStatus,
        familyName: m.familyName,
        qrToken: m.qrToken,
        joinedAt: m.joinedAt.toISOString(),
      }))}
      initialChannels={channels.map((c) => ({
        id: c.id,
        provider: c.provider,
        label: c.label,
        accountName: c.accountName,
        accountNumber: c.accountNumber,
        instructions: c.instructions,
        qrImageUrl: c.qrImageUrl,
      }))}
      initialFunds={funds.map((f) => ({
        id: f.id,
        name: f.name,
        description: f.description,
        goalAmount: f.goalAmount,
      }))}
      initialDonations={donations.map((d) => ({
        id: d.id,
        donorName: d.donorName,
        amount: d.amount,
        currency: d.currency,
        referenceNo: d.referenceNo,
        proofUrl: d.proofUrl,
        notes: d.notes,
        status: d.status,
        receiptNo: d.receiptNo,
        verifiedByName: d.verifiedBy?.fullName ?? null,
        createdAt: d.createdAt.toISOString(),
        fundName: d.fund.name,
        channelLabel: d.channel.label,
      }))}
      initialEvents={events.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        location: e.location,
        startAt: e.startAt.toISOString(),
      }))}
      initialAuditLogs={auditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entityType,
        details: l.details,
        actorName: l.actor.fullName,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  );
}

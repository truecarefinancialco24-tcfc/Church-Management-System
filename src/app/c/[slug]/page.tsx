import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessAdmin,
  canManageChurch,
  canManageFinance,
  canPostAnnouncement,
  canViewPrivatePrayers,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { parseCustomModules } from "@/lib/custom-modules";
import {
  parseCommentReactions,
  parsePostImages,
  summarizeReactions,
} from "@/lib/post-utils";
import { getSubscriptionLifecycle, normalizePlanTier } from "@/lib/plans";
import { maybeSendChurchRenewalReminder } from "@/lib/subscription-alerts";
import { ChurchPortalClient } from "@/components/ChurchPortalClient";

export const dynamic = "force-dynamic";

export default async function ChurchPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ref?: string }>;
}) {
  const { slug } = await params;
  const resolvedSearch = await searchParams;
  const refLeaderId = resolvedSearch?.ref?.trim() || null;
  const church = await getChurchBySlug(slug);
  if (!church) notFound();

  const user = await getCurrentUser();
  const membership = user ? await getChurchMembership(church.id, user.id) : null;
  const seesAllPrivate = canViewPrivatePrayers(membership?.role);
  const isFinance = canManageFinance(membership?.role);
  const isAdminLeader = canAccessAdmin(membership?.role);
  const customModules = parseCustomModules(church.customModules);
  const tier = normalizePlanTier(church.planTier);
  const hasLiveSermons =
    tier === "ADVANCE" || tier === "PRO" || customModules.sermonsHub;
  const lifecycle = getSubscriptionLifecycle(church.planExpiresAt);

  // Automatically dispatch stage-deduplicated Gmail renewal reminder when nearing/past expiry
  if (lifecycle.state !== "ACTIVE") {
    await maybeSendChurchRenewalReminder(church.id).catch(() => {});
  }

  const [
    members,
    lifeGroups,
    attendanceRecords,
    events,
    channels,
    funds,
    fundTotals,
    donations,
    expenses,
    announcements,
    prayers,
    devotionals,
    subscriptions,
    platformSettings,
    sermons,
    bookings,
    featureRequests,
    serviceRosters,
    churchPosts,
    memberWarnings,
    chatRooms,
    videoMeetings,
  ] = await Promise.all([
    prisma.churchMembership.findMany({
      where: { churchId: church.id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            coverUrl: true,
          },
        },
        lifeGroupLinks: {
          include: {
            lifeGroup: { select: { id: true, name: true, color: true, category: true } },
          },
        },
        attendanceRecords: {
          where: { status: { in: ["PRESENT", "LATE"] } },
          orderBy: { serviceDate: "desc" },
          take: 8,
        },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.lifeGroup.findMany({
      where: { churchId: church.id },
      include: {
        members: {
          include: {
            membership: { include: { user: { select: { fullName: true } } } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.attendanceRecord.findMany({
      where: { churchId: church.id },
      orderBy: { serviceDate: "desc" },
    }),
    prisma.churchEvent.findMany({
      where: { churchId: church.id },
      include: {
        registrations: { select: { membershipId: true } },
      },
      orderBy: { startAt: "asc" },
    }),
    prisma.givingChannel.findMany({
      where: { churchId: church.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.givingFund.findMany({
      where: { churchId: church.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.donation.groupBy({
      by: ["fundId"],
      where: { churchId: church.id, status: "VERIFIED" },
      _sum: { amount: true },
    }),
    isFinance
      ? prisma.donation.findMany({
          where: { churchId: church.id },
          include: {
            fund: { select: { id: true, name: true } },
            channel: { select: { id: true, label: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : membership
        ? prisma.donation.findMany({
            where: { churchId: church.id, membershipId: membership.id },
            include: {
              fund: { select: { id: true, name: true } },
              channel: { select: { id: true, label: true } },
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    isFinance
      ? prisma.expense.findMany({
          where: { churchId: church.id },
          include: { recordedBy: { select: { fullName: true } } },
          orderBy: { expenseDate: "desc" },
        })
      : Promise.resolve([]),
    prisma.announcement.findMany({
      where: { churchId: church.id },
      include: { author: { select: { fullName: true } } },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    }),
    prisma.prayerRequest.findMany({
      where: {
        churchId: church.id,
        ...(seesAllPrivate
          ? {}
          : user
            ? { OR: [{ visibility: "PUBLIC" }, { authorId: user.id }] }
            : { visibility: "PUBLIC" }),
      },
      include: {
        author: { select: { id: true, fullName: true } },
        interactions: user
          ? { where: { userId: user.id }, select: { id: true } }
          : false,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.devotional.findMany({
      where: { churchId: church.id },
      include: { author: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.subscriptionRecord.findMany({
      where: { churchId: church.id },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    }),
    hasLiveSermons
      ? prisma.churchSermon.findMany({
          where: { churchId: church.id },
          orderBy: [{ isLive: "desc" }, { preachedAt: "desc" }],
        })
      : Promise.resolve([]),
    customModules.pastoralBooking && user
      ? prisma.pastoralBooking.findMany({
          where: isAdminLeader
            ? { churchId: church.id }
            : { churchId: church.id, requesterName: user.fullName },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    isAdminLeader
      ? prisma.featureRequest.findMany({
          where: { churchId: church.id },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    prisma.serviceRoster.findMany({
      where: { churchId: church.id },
      orderBy: { serviceDate: "desc" },
      take: 40,
    }),
    prisma.churchPost.findMany({
      where: {
        churchId: church.id,
        ...(isAdminLeader
          ? { status: { in: ["PUBLISHED", "PENDING_REVIEW"] } }
          : user
            ? {
                OR: [
                  { status: "PUBLISHED" },
                  { status: "PENDING_REVIEW", authorId: user.id },
                ],
              }
            : { status: "PUBLISHED" }),
      },
      include: {
        author: { select: { id: true, fullName: true, avatarUrl: true } },
        likes: { select: { userId: true, reaction: true } },
        comments: {
          include: {
            author: { select: { id: true, fullName: true, avatarUrl: true } },
          },
          orderBy: { createdAt: "asc" },
          take: 40,
        },
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 40,
    }),
    membership
      ? prisma.memberWarning.findMany({
          where: isAdminLeader
            ? { churchId: church.id }
            : { churchId: church.id, membershipId: membership.id },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
    user && membership && membership.memberStatus !== "PENDING_APPROVAL"
      ? prisma.chatRoom.findMany({
          where: {
            churchId: church.id,
            members: { some: { userId: user.id } },
          },
          include: {
            members: {
              include: {
                user: { select: { id: true, fullName: true, avatarUrl: true } },
              },
            },
            messages: {
              orderBy: { createdAt: "desc" },
              take: 1,
              include: {
                sender: { select: { id: true, fullName: true } },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 40,
        })
      : Promise.resolve([]),
    membership && membership.memberStatus !== "PENDING_APPROVAL"
      ? prisma.videoMeeting.findMany({
          where: { churchId: church.id },
          orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
          take: 30,
        })
      : Promise.resolve([]),
  ]);

  const memberTitleByUserId = new Map(
    members.map((m) => [m.userId, m.ministryTitle || m.role])
  );

  const totalMap = new Map(fundTotals.map((t) => [t.fundId, t._sum.amount ?? 0]));

  return (
    <ChurchPortalClient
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
        planTier: church.planTier,
        billingCycle: church.billingCycle,
        planExpiresAt: church.planExpiresAt ? church.planExpiresAt.toISOString() : null,
        accountStatus: church.accountStatus,
        statusReason: church.statusReason,
        hasFinancePassword: Boolean(church.financePasswordHash),
        customModules,
      }}
      user={
        user
          ? {
              id: user.id,
              fullName: user.fullName,
              email: user.email,
              avatarUrl: user.avatarUrl,
              coverUrl: user.coverUrl,
            }
          : null
      }
      refLeaderId={refLeaderId}
      isPlatformAdmin={Boolean(user?.isPlatformAdmin)}
      membership={
        membership
          ? {
              id: membership.id,
              role: membership.role,
              memberStatus: membership.memberStatus,
              familyName: membership.familyName,
              qrToken: membership.qrToken,
              joinedAt: membership.joinedAt.toISOString(),
            }
          : null
      }
      permissions={{
        isOwner: membership?.role === "OWNER",
        canAccessAdmin: canAccessAdmin(membership?.role),
        canManageChurch: membership?.role === "OWNER",
        canManageFinance: isFinance,
        canTrackAttendance: Boolean(
          membership &&
            (membership.role === "OWNER" ||
              membership.role === "ADMIN" ||
              membership.canTrackAttendance)
        ),
        canPostAnnouncement: canPostAnnouncement(membership?.role),
        canViewPrivatePrayers: seesAllPrivate,
      }}
      initialMembers={members.map((m) => ({
        id: m.id,
        userId: m.userId,
        fullName: m.user.fullName,
        email: m.user.email,
        phone: m.user.phone,
        avatarUrl: m.user.avatarUrl,
        coverUrl: m.user.coverUrl,
        role: m.role,
        ministryTitle: m.ministryTitle,
        memberStatus: m.memberStatus,
        ageGroup: m.ageGroup,
        familyName: m.familyName,
        birthday: m.birthday,
        address: m.address,
        ministryTeam: m.ministryTeam,
        discipleshipStage: m.discipleshipStage,
        discipleshipHealth: m.discipleshipHealth,
        discipleshipNotes: m.discipleshipNotes,
        followUpStatus: m.followUpStatus,
        lastFollowedUpAt: m.lastFollowedUpAt
          ? m.lastFollowedUpAt.toISOString()
          : null,
        followedUpByName: m.followedUpByName,
        followUpNotes: m.followUpNotes,
        canTrackAttendance: m.canTrackAttendance,
        invitedByMembershipId: m.invitedByMembershipId,
        qrToken: m.qrToken,
        joinedAt: m.joinedAt.toISOString(),
        lifeGroups: m.lifeGroupLinks.map((l) => l.lifeGroup),
        recentAttendance: m.attendanceRecords.map((a) => ({
          serviceDate: a.serviceDate,
          serviceType: a.serviceType,
          status: a.status,
        })),
      }))}
      initialGroups={lifeGroups.map((g) => ({
        id: g.id,
        name: g.name,
        category: g.category,
        color: g.color,
        leaderName: g.leaderName,
        schedule: g.schedule,
        description: g.description,
        memberIds: g.members.map((m) => m.membershipId),
        memberNames: g.members.map((m) => m.membership.user.fullName),
      }))}
      initialAttendance={attendanceRecords.map((a) => ({
        membershipId: a.membershipId,
        serviceDate: a.serviceDate,
        serviceType: a.serviceType,
        status: a.status,
      }))}
      initialEvents={events.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        location: e.location,
        category: e.category,
        eventKind: e.eventKind,
        goalTarget: e.goalTarget,
        progressPercent: e.progressPercent,
        posterUrl: e.posterUrl,
        startAt: e.startAt.toISOString(),
        registeredCount: e.registrations.length,
        isRegistered: membership
          ? e.registrations.some((r) => r.membershipId === membership.id)
          : false,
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
        raisedAmount: totalMap.get(f.id) ?? 0,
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
        createdAt: d.createdAt.toISOString(),
        fundId: d.fund.id,
        fundName: d.fund.name,
        channelLabel: d.channel.label,
        membershipId: d.membershipId,
      }))}
      initialExpenses={expenses.map((ex) => ({
        id: ex.id,
        title: ex.title,
        category: ex.category,
        amount: ex.amount,
        expenseDate: ex.expenseDate.toISOString(),
        notes: ex.notes,
        recordedByName: ex.recordedBy?.fullName ?? null,
      }))}
      initialAnnouncements={announcements.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        category: a.category,
        isPinned: a.isPinned,
        authorName: a.author.fullName,
        createdAt: a.createdAt.toISOString(),
      }))}
      initialPrayers={prayers.map((p) => ({
        id: p.id,
        title: p.title,
        content: p.content,
        visibility: p.visibility,
        isAnonymous: p.isAnonymous,
        prayedCount: p.prayedCount,
        createdAt: p.createdAt.toISOString(),
        authorName:
          p.isAnonymous && !seesAllPrivate && p.authorId !== user?.id
            ? "Church Member (Anonymous)"
            : p.author.fullName,
        hasPrayed: Array.isArray(p.interactions) && p.interactions.length > 0,
      }))}
      initialDevotionals={devotionals.map((d) => ({
        id: d.id,
        title: d.title,
        scripture: d.scripture,
        content: d.content,
        publishedDate: d.publishedDate,
        authorName: d.author.fullName,
      }))}
      initialSubscriptions={subscriptions.map((s) => ({
        id: s.id,
        planTier: s.planTier,
        billingCycle: s.billingCycle,
        amount: s.amount,
        discountPercent: s.discountPercent,
        status: s.status,
        paymentMethod: s.paymentMethod,
        referenceNo: s.referenceNo,
        proofUrl: s.proofUrl,
        reviewNote: s.reviewNote,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
      }))}
      platformSettings={{
        platformName: platformSettings.platformName,
        gcashName: platformSettings.gcashName,
        gcashNumber: platformSettings.gcashNumber,
        mayaName: platformSettings.mayaName,
        mayaNumber: platformSettings.mayaNumber,
        bankName: platformSettings.bankName,
        bankAccountName: platformSettings.bankAccountName,
        bankAccountNumber: platformSettings.bankAccountNumber,
        paymentInstructions: platformSettings.paymentInstructions,
        basicFreeMonths: platformSettings.basicFreeMonths,
        advanceMonthlyPrice: platformSettings.advanceMonthlyPrice,
        proMonthlyPrice: platformSettings.proMonthlyPrice,
        yearlyDiscountPercent: platformSettings.yearlyDiscountPercent,
      }}
      initialSermons={sermons.map((s) => ({
        id: s.id,
        title: s.title,
        speaker: s.speaker,
        series: s.series,
        videoUrl: s.videoUrl,
        notes: s.notes,
        isLive: s.isLive,
        preachedAt: s.preachedAt,
        createdAt: s.createdAt.toISOString(),
      }))}
      initialBookings={bookings.map((b) => ({
        id: b.id,
        requesterName: b.requesterName,
        contactInfo: b.contactInfo,
        bookingType: b.bookingType,
        preferredDate: b.preferredDate,
        notes: b.notes,
        status: b.status,
        createdAt: b.createdAt.toISOString(),
      }))}
      initialFeatureRequests={featureRequests.map((r) => ({
        id: r.id,
        submittedByName: r.submittedByName,
        title: r.title,
        description: r.description,
        category: r.category,
        priority: r.priority,
        budgetNote: r.budgetNote,
        status: r.status,
        adminReply: r.adminReply,
        createdAt: r.createdAt.toISOString(),
      }))}
      initialRosters={serviceRosters.map((r) => ({
        id: r.id,
        serviceDate: r.serviceDate,
        serviceTitle: r.serviceTitle,
        preacher: r.preacher,
        worshipLeader: r.worshipLeader,
        musicians: r.musicians,
        ushers: r.ushers,
        mediaSound: r.mediaSound,
        kidsMinistry: r.kidsMinistry,
        intercessors: r.intercessors,
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
      }))}
      initialPosts={churchPosts.map((p) => {
        const imgs = parsePostImages(p.imageUrl, p.imageUrls);
        const rx = summarizeReactions(p.likes, user?.id ?? null);
        return {
          id: p.id,
          authorId: p.authorId,
          authorName: p.author.fullName,
          authorAvatarUrl: p.author.avatarUrl,
          authorTitle: memberTitleByUserId.get(p.authorId) || null,
          postType: p.postType,
          content: p.content,
          imageUrl: imgs[0] || null,
          imageUrls: imgs,
          videoUrl: p.videoUrl || null,
          status: p.status,
          flagReason: p.flagReason,
          isPinned: p.isPinned,
          createdAt: p.createdAt.toISOString(),
          likeCount: rx.likeCount,
          hasLiked: rx.hasLiked,
          myReaction: rx.myReaction,
          reactions: rx.reactions,
          comments: p.comments.map((c) => ({
            id: c.id,
            authorId: c.authorId,
            authorName: c.author.fullName,
            authorAvatarUrl: c.author.avatarUrl,
            parentCommentId: c.parentCommentId || null,
            content: c.content,
            reactions: parseCommentReactions(c.reactions),
            createdAt: c.createdAt.toISOString(),
          })),
        };
      })}
      initialWarnings={memberWarnings.map((w) => ({
        id: w.id,
        membershipId: w.membershipId,
        issuedByName: w.issuedByName,
        source: w.source,
        category: w.category,
        reason: w.reason,
        acknowledgedAt: w.acknowledgedAt ? w.acknowledgedAt.toISOString() : null,
        createdAt: w.createdAt.toISOString(),
      }))}
      initialChatRooms={chatRooms.map((r) => ({
        id: r.id,
        kind: r.kind,
        name: r.name,
        createdById: r.createdById,
        updatedAt: r.updatedAt.toISOString(),
        members: r.members.map((m) => ({
          userId: m.userId,
          fullName: m.user.fullName,
          avatarUrl: m.user.avatarUrl,
        })),
        lastMessage: r.messages[0]
          ? {
              id: r.messages[0].id,
              senderId: r.messages[0].senderId,
              senderName: r.messages[0].sender.fullName,
              content: r.messages[0].content,
              createdAt: r.messages[0].createdAt.toISOString(),
            }
          : null,
      }))}
      initialMeetings={videoMeetings.map((m) => ({
        id: m.id,
        title: m.title,
        category: m.category,
        roomCode: m.roomCode,
        hostName: m.hostName,
        scheduledFor: m.scheduledFor,
        defaultEngine: m.defaultEngine,
        customLink: m.customLink,
        isActive: m.isActive,
        createdById: m.createdById,
        createdAt: m.createdAt.toISOString(),
      }))}
    />
  );
}

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, verifyPassword } from "@/lib/auth";
import { parseCustomModules } from "@/lib/custom-modules";
import { getMailerStatus } from "@/lib/mailer";
import { getSmsStatus } from "@/lib/sms";
import { SuperAdminClient } from "@/components/SuperAdminClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth?next=/super-admin");
  }
  if (!user.isPlatformAdmin) {
    redirect("/");
  }

  const [
    churches,
    subscriptions,
    totalUsers,
    platformUsers,
    settings,
    adminAuthRecord,
    featureRequests,
  ] = await Promise.all([
      prisma.church.findMany({
        include: {
          _count: {
            select: { memberships: true, lifeGroups: true, donations: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.subscriptionRecord.findMany({
        include: {
          church: {
            select: { id: true, name: true, slug: true, city: true, planTier: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.user.count(),
      prisma.user.findMany({
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isPlatformAdmin: true,
          accountStatus: true,
          statusReason: true,
          createdAt: true,
          memberships: {
            select: {
              role: true,
              church: {
                select: { id: true, name: true, slug: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.platformSettings.upsert({
        where: { id: "default" },
        update: {},
        create: { id: "default" },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { passwordHash: true },
      }),
      prisma.featureRequest.findMany({
        include: {
          church: {
            select: { id: true, name: true, slug: true, planTier: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

  const isUsingDefaultPassword = adminAuthRecord
    ? await verifyPassword("password123", adminAuthRecord.passwordHash)
    : false;

  return (
    <SuperAdminClient
      adminUser={{ id: user.id, fullName: user.fullName, email: user.email }}
      isUsingDefaultPassword={isUsingDefaultPassword}
      mailerStatus={getMailerStatus()}
      smsStatus={getSmsStatus()}
      initialRequireUserApproval={Boolean(settings.requireUserApproval)}
      totalUsers={totalUsers}
      initialUsers={platformUsers.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        isPlatformAdmin: u.isPlatformAdmin,
        accountStatus: u.accountStatus,
        statusReason: u.statusReason,
        createdAt: u.createdAt.toISOString(),
        churches: u.memberships.map((m) => ({
          id: m.church.id,
          name: m.church.name,
          slug: m.church.slug,
          role: m.role,
        })),
      }))}
      initialChurches={churches.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        city: c.city,
        primaryColor: c.primaryColor,
        planTier: c.planTier,
        billingCycle: c.billingCycle,
        planExpiresAt: c.planExpiresAt ? c.planExpiresAt.toISOString() : null,
        isVerified: c.isVerified,
        accountStatus: c.accountStatus,
        statusReason: c.statusReason,
        customModules: parseCustomModules(c.customModules),
        memberCount: c._count.memberships,
        lifeGroupCount: c._count.lifeGroups,
        createdAt: c.createdAt.toISOString(),
      }))}
      initialSubscriptions={subscriptions.map((s) => ({
        id: s.id,
        churchId: s.churchId,
        churchName: s.church.name,
        churchSlug: s.church.slug,
        churchCity: s.church.city,
        planTier: s.planTier,
        billingCycle: s.billingCycle,
        amount: s.amount,
        discountPercent: s.discountPercent,
        status: s.status,
        paymentMethod: s.paymentMethod,
        referenceNo: s.referenceNo,
        proofUrl: s.proofUrl,
        submittedByName: s.submittedByName,
        reviewNote: s.reviewNote,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
      }))}
      initialSettings={{
        platformName: settings.platformName,
        gcashName: settings.gcashName,
        gcashNumber: settings.gcashNumber,
        mayaName: settings.mayaName,
        mayaNumber: settings.mayaNumber,
        bankName: settings.bankName,
        bankAccountName: settings.bankAccountName,
        bankAccountNumber: settings.bankAccountNumber,
        paymentInstructions: settings.paymentInstructions,
        basicFreeMonths: settings.basicFreeMonths,
        advanceMonthlyPrice: settings.advanceMonthlyPrice,
        proMonthlyPrice: settings.proMonthlyPrice,
        yearlyDiscountPercent: settings.yearlyDiscountPercent,
      }}
      initialFeatureRequests={featureRequests.map((r) => ({
        id: r.id,
        churchId: r.churchId,
        churchName: r.church.name,
        churchSlug: r.church.slug,
        churchPlanTier: r.church.planTier,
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
    />
  );
}

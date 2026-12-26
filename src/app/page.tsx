import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  Calendar,
  HeartHandshake,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { ChurchDirectoryClient } from "@/components/ChurchDirectoryClient";
import { ChurchEmblem } from "@/components/ChurchEmblem";
import { PricingSection } from "@/components/PricingSection";
import { InstallShareSection } from "@/components/InstallShareSection";
import { parseCustomModules } from "@/lib/custom-modules";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();

  const [churches, myMemberships, platformSettings] = await Promise.all([
    prisma.church.findMany({
      include: {
        _count: {
          select: { memberships: true, lifeGroups: true, givingChannels: true },
        },
      },
      orderBy: [{ isVerified: "desc" }, { createdAt: "asc" }],
    }),
    user
      ? prisma.churchMembership.findMany({
          where: { userId: user.id },
          include: {
            church: {
              select: {
                id: true,
                name: true,
                slug: true,
                primaryColor: true,
                city: true,
                isVerified: true,
              },
            },
          },
          orderBy: { joinedAt: "desc" },
        })
      : Promise.resolve([]),
    prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    }),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[#090b10] text-slate-100">
      <Navbar user={user} />

      <main className="flex-1">
        {/* My Churches Quick Switcher (Shown right at top when signed in — even for unlisted churches!) */}
        {myMemberships.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
            <div className="rounded-2xl border border-[#e5b454]/45 bg-gradient-to-r from-[#241c0d] via-[#141821] to-[#141821] p-5 shadow-lg">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-widest text-[#e5b454]">
                  My Church Account
                </h2>
                <span className="text-xs text-slate-300">
                  Signed in as <strong className="text-white">{user?.fullName}</strong>
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {myMemberships.map((m) => (
                  <Link
                    key={m.id}
                    href={`/c/${m.church.slug}`}
                    className="group flex items-center justify-between rounded-xl border border-[#e5b454]/30 bg-[#0d1017] p-3.5 transition hover:border-[#e5b454]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ChurchEmblem color={m.church.primaryColor} size={36} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="truncate text-sm font-bold text-white">
                            {m.church.name}
                          </p>
                          {m.church.isVerified && (
                            <BadgeCheck className="h-4 w-4 shrink-0 text-[#e5b454]" />
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          Tap to open • <span className="font-semibold text-[#e5b454]">{m.role}</span>
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#e5b454] transition group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Dark Luxury Hero */}
        <section className="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_top,_rgba(229,180,84,0.16),_transparent_60%)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <div className="mx-auto max-w-3xl text-center">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#e5b454]/30 bg-[#e5b454]/10 px-3.5 py-1 text-xs font-semibold text-[#f3ca74]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>All-in-One Multi-Tenant Church Management System</span>
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Isa ra ka App.{" "}
                <span className="bg-gradient-to-r from-[#f5cf7b] via-[#e5b454] to-[#c78d2b] bg-clip-text text-transparent">
                  Kanya-Kanyang Church &amp; Account.
                </span>
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
                Every church gets its own complete mobile Church Management System —{" "}
                <strong className="text-white">
                  Dashboard, Members &amp; Discipleship Journey, Life Groups, Live Attendance,
                  Events, Direct-to-Account Finances, and Reports
                </strong>{" "}
                — all under their own church name and isolated account.
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/create-church"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e5b454] to-[#d49a35] px-6 py-3.5 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 sm:w-auto"
                >
                  <PlusCircle className="h-4 w-4" />
                  Create Your Church Space
                </Link>
                <Link
                  href="/install"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#141821] px-6 py-3.5 text-sm font-semibold text-white transition hover:border-[#e5b454]/50 hover:bg-[#1a202c] sm:w-auto"
                >
                  Install App &amp; Share QR
                  <ArrowRight className="h-4 w-4 text-[#e5b454]" />
                </Link>
              </div>
            </div>

            {/* 4 Key System Capabilities */}
            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#e5b454]/15 text-[#e5b454]">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Members &amp; Discipleship
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Member profiles, roles, family records, and 5-stage Discipleship Journey tracking.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Building2 className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Life Groups &amp; Attendance
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Manage Life Groups, Youth &amp; Kids ministries, and 1-tap Present/Absent tracking.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <HeartHandshake className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Direct Church Finances
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Direct GCash/Maya/Bank accounts per church, Income vs. Expenses, and Treasurer verification.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Events, Prayer &amp; Reports
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Event RSVP banners, Attendance Trend charts, Member Status donut, Bible Reading &amp; Prayer Wall.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Active Churches Directory */}
        <section id="directory" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Active Churches on ChurchOne
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Open any church to experience their branded portal, or create your own church workspace.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#e5b454]" /> Strict Multi-Tenant Isolation
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-emerald-400" /> All-in-One Mobile App
              </span>
            </div>
          </div>

          <ChurchDirectoryClient
            churches={churches
              .filter(
                (c) =>
                  c.accountStatus === "ACTIVE" &&
                  !parseCustomModules(c.customModules).privateDirectory
              )
              .map((c) => ({
                id: c.id,
                name: c.name,
                slug: c.slug,
                tagline: c.tagline,
                city: c.city,
                serviceSchedule: c.serviceSchedule,
                logoUrl: c.logoUrl,
                primaryColor: c.primaryColor,
                isVerified: c.isVerified,
                memberCount: c._count.memberships,
                lifeGroupCount: c._count.lifeGroups,
                hasDirectGiving: c._count.givingChannels > 0,
              }))}
          />
        </section>

        {/* Free Basic + Advance & Pro Pricing (Editable from Super Admin) */}
        <PricingSection
          pricing={{
            basicFreeMonths: platformSettings.basicFreeMonths,
            advanceMonthlyPrice: platformSettings.advanceMonthlyPrice,
            proMonthlyPrice: platformSettings.proMonthlyPrice,
            yearlyDiscountPercent: platformSettings.yearlyDiscountPercent,
          }}
        />

        {/* Scan QR Code, Install on Phone & Share ChurchOne */}
        <InstallShareSection />
      </main>

      <footer className="border-t border-white/10 bg-[#0b0e15] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>ChurchOne — Multi-Tenant All-in-One Church Management System</p>
          <p>Dark &amp; Gold Mobile PWA • Direct-to-Church Accounts</p>
        </div>
      </footer>
    </div>
  );
}

"use client";

import Link from "next/link";
import {
  Archive,
  ArrowLeft,
  CloudDownload,
  Crown,
  LogIn,
  ShieldCheck,
  Snowflake,
} from "lucide-react";
import { ChurchEmblem } from "../ChurchEmblem";
import { ChurchInfo } from "./types";

interface AccountStatusScreenProps {
  church: ChurchInfo;
  user: { id: string; fullName: string; email: string } | null;
  canManageChurch: boolean;
  isPlatformAdmin: boolean;
}

export function AccountStatusScreen({
  church,
  user,
  canManageChurch,
  isPlatformAdmin,
}: AccountStatusScreenProps) {
  const isFrozen = church.accountStatus === "FROZEN";

  return (
    <div className="min-h-screen bg-[#090b10] px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-1.5 text-xs font-bold text-slate-300 hover:border-[#e5b454]/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#e5b454]" />
            Back to ChurchOne Hub
          </Link>

          {isPlatformAdmin && (
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Crown className="h-3.5 w-3.5" />
              {isFrozen ? "Unfreeze" : "Restore"} in Super Admin
            </Link>
          )}
        </div>

        <div
          className={`space-y-4 rounded-3xl border p-7 text-center ${
            isFrozen
              ? "border-sky-500/40 bg-gradient-to-b from-[#0e1b29] to-[#141821]"
              : "border-amber-500/35 bg-gradient-to-b from-[#1e1a10] to-[#141821]"
          }`}
        >
          <div className="mx-auto flex justify-center">
            <ChurchEmblem
              color={church.primaryColor}
              logoUrl={church.logoUrl}
              alt={church.name}
              size={56}
            />
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
              isFrozen
                ? "bg-sky-500/20 text-sky-300"
                : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {isFrozen ? (
              <>
                <Snowflake className="h-3.5 w-3.5" />
                Account Temporarily Frozen
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" />
                Church Workspace Archived
              </>
            )}
          </div>

          <h1 className="text-xl font-extrabold text-white">{church.name}</h1>

          <p className="text-xs leading-relaxed text-slate-300">
            {isFrozen
              ? "This church account is currently frozen by the Platform Administrator. Access is temporarily suspended while keeping all church records safely preserved."
              : "This church workspace has been archived and is no longer active for daily congregation access. All historical church records remain safely preserved."}
          </p>

          {church.statusReason && (
            <div className="rounded-2xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-xs text-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Admin Note
              </p>
              <p className="mt-1">{church.statusReason}</p>
            </div>
          )}

          <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-[11px] font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>100% of church data is intact and can be restored anytime.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {(canManageChurch || isPlatformAdmin) && (
              <a
                href={`/api/churches/${church.slug}/backup`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-extrabold text-sky-200 hover:bg-sky-500/25"
              >
                <CloudDownload className="h-4 w-4" />
                Download Full Backup (.json)
              </a>
            )}

            {!user && (
              <Link
                href={`/auth?next=/c/${church.slug}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-4 py-2.5 text-xs font-extrabold text-[#090b10]"
              >
                <LogIn className="h-4 w-4" />
                Pastor / Admin Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

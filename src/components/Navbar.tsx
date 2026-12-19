"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crown, LogOut, PlusCircle, User as UserIcon } from "lucide-react";
import { ChurchEmblem } from "./ChurchEmblem";

interface NavbarUser {
  id: string;
  fullName: string;
  email: string;
  isPlatformAdmin?: boolean;
}

export function Navbar({ user }: { user: NavbarUser | null }) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0e15]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <ChurchEmblem color="#e5b454" size={34} />
          <div>
            <span className="text-lg font-extrabold tracking-tight text-white">
              Church<span className="text-[#e5b454]">One</span>
            </span>
            <p className="hidden text-[10px] uppercase tracking-widest text-slate-400 sm:block">
              Church Management Platform
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          {user?.isPlatformAdmin && (
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/15 px-3 py-2 text-xs font-extrabold text-[#e5b454] transition hover:bg-[#e5b454]/25"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>Super Admin</span>
            </Link>
          )}
          <Link
            href="/#pricing"
            className="hidden rounded-xl px-3 py-2 text-xs font-bold text-slate-300 transition hover:text-[#e5b454] sm:inline-block sm:text-sm"
          >
            Pricing
          </Link>
          <Link
            href="/install"
            className="hidden rounded-xl px-3 py-2 text-xs font-bold text-slate-300 transition hover:text-[#e5b454] md:inline-block sm:text-sm"
          >
            Install / QR
          </Link>
          <Link
            href="/create-church"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e5b454] to-[#d49a35] px-3.5 py-2 text-xs font-bold text-[#090b10] shadow-md shadow-[#e5b454]/15 transition hover:brightness-110 sm:text-sm"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Create Church</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#141821] px-3 py-1.5 sm:flex">
                <UserIcon className="h-4 w-4 text-[#e5b454]" />
                <span className="max-w-[140px] truncate text-xs font-semibold text-slate-200">
                  {user.fullName}
                </span>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#141821] px-2.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="rounded-xl border border-white/15 bg-[#141821] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/10 sm:text-sm"
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

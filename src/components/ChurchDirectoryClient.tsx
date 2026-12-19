"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  HeartHandshake,
  MapPin,
  Search,
  Users,
} from "lucide-react";
import { ChurchEmblem } from "./ChurchEmblem";

interface ChurchSummary {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  city: string | null;
  serviceSchedule: string | null;
  logoUrl?: string | null;
  primaryColor: string;
  isVerified: boolean;
  memberCount: number;
  lifeGroupCount: number;
  hasDirectGiving: boolean;
}

export function ChurchDirectoryClient({ churches }: { churches: ChurchSummary[] }) {
  const [search, setSearch] = useState("");

  const filtered = churches.filter((c) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.city && c.city.toLowerCase().includes(q)) ||
      c.slug.toLowerCase().includes(q) ||
      (c.tagline && c.tagline.toLowerCase().includes(q))
    );
  });

  return (
    <div>
      <div className="relative mb-6 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search church name, city, or link slug..."
          className="w-full rounded-xl border border-white/10 bg-[#141821] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-[#e5b454] focus:ring-2 focus:ring-[#e5b454]/20"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#121620] p-10 text-center">
          <p className="text-sm font-semibold text-slate-200">
            {search.trim()
              ? `No churches matched "${search}".`
              : "No churches registered yet. Create the first church workspace on ChurchOne!"}
          </p>
          <Link
            href="/create-church"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-5 py-2.5 text-xs font-extrabold text-[#090b10]"
          >
            Create Your Church Space (6 Months Free Basic)
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((church) => (
            <Link
              key={church.id}
              href={`/c/${church.slug}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121620] transition hover:-translate-y-0.5 hover:border-[#e5b454]/50"
            >
              <div
                className="h-1.5 w-full"
                style={{ backgroundColor: church.primaryColor }}
              />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start gap-3">
                  <ChurchEmblem
                    color={church.primaryColor}
                    logoUrl={church.logoUrl}
                    alt={church.name}
                    size={42}
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-base font-bold text-white group-hover:text-[#e5b454]">
                        {church.name}
                      </h3>
                      {church.isVerified && (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-[#e5b454]" />
                      )}
                    </div>
                    <p className="font-mono text-xs text-slate-500">/c/{church.slug}</p>
                  </div>
                </div>

                {church.tagline && (
                  <p className="mt-3 line-clamp-2 text-xs italic text-[#e5b454]/90">
                    &ldquo;{church.tagline}&rdquo;
                  </p>
                )}

                <div className="mt-4 space-y-1.5 text-xs text-slate-400">
                  {church.city && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{church.city}</span>
                    </p>
                  )}
                  {church.serviceSchedule && (
                    <p className="flex items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{church.serviceSchedule}</span>
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs">
                  <div className="flex items-center gap-3 text-slate-400">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-200">
                      <Users className="h-3.5 w-3.5 text-[#e5b454]" />
                      {church.memberCount}
                    </span>
                    {church.hasDirectGiving && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                        <HeartHandshake className="h-3 w-3" />
                        Direct Account
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-[#e5b454]">
                    Open App
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

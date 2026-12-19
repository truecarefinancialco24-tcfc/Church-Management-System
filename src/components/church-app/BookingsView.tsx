"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { AppScreen, PastoralBookingItem } from "./types";

interface BookingsViewProps {
  churchSlug: string;
  user: { id: string; fullName: string; email: string } | null;
  bookings: PastoralBookingItem[];
  canManage: boolean;
  onNavigate: (screen: AppScreen) => void;
  onBookingsChange: (next: PastoralBookingItem[]) => void;
}

const BOOKING_TYPES = [
  { value: "COUNSELING", label: "Pastoral Counseling" },
  { value: "BAPTISM", label: "Water Baptism" },
  { value: "HOUSE_BLESSING", label: "House / Business Blessing" },
  { value: "DEDICATION", label: "Child Dedication" },
  { value: "WEDDING", label: "Wedding Inquiry" },
] as const;

const TYPE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  BOOKING_TYPES.map((t) => [t.value, t.label])
);

export function BookingsView({
  churchSlug,
  user,
  bookings,
  canManage,
  onNavigate,
  onBookingsChange,
}: BookingsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [requesterName, setRequesterName] = useState(user?.fullName || "");
  const [contactInfo, setContactInfo] = useState(user?.email || "");
  const [bookingType, setBookingType] = useState<string>("COUNSELING");
  const [preferredDate, setPreferredDate] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requesterName,
          contactInfo: contactInfo || undefined,
          bookingType,
          preferredDate,
          notes: notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit booking request.");
      } else if (data.booking) {
        onBookingsChange([data.booking, ...bookings]);
        setPreferredDate("");
        setNotes("");
        setShowForm(false);
        setNotice(
          "Appointment request submitted! Your Pastor/Church Admin will confirm your schedule."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusUpdate(
    id: string,
    status: "CONFIRMED" | "COMPLETED" | "DECLINED"
  ) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/bookings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (res.ok && data.booking) {
        onBookingsChange(
          bookings.map((b) =>
            b.id === id ? { ...b, status: data.booking.status } : b
          )
        );
      } else {
        setError(data.error || "Failed to update booking.");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => onNavigate("more")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Pastoral Care Booking
        </button>
        {user ? (
          <button
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
          >
            <Plus className="h-3.5 w-3.5" /> Book Appointment
          </button>
        ) : (
          <Link
            href={`/auth?next=/c/${churchSlug}`}
            className="rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
          >
            Sign In to Book
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-[#e5b454]/30 bg-[#e5b454]/10 px-3.5 py-2.5 text-[11px] font-semibold text-[#e5b454]">
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>
          Exclusive Custom Add-On enabled for your church — schedule counseling, baptism, house blessing, child dedication, or wedding inquiries.
        </span>
      </div>

      {notice && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-300">
          {error}
        </div>
      )}

      {showForm && user && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-white/10 bg-[#141821] p-4"
        >
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#e5b454]">
            Request Pastoral Care / Ministry Service
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                Service Type
              </label>
              <select
                value={bookingType}
                onChange={(e) => setBookingType(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              >
                {BOOKING_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                Preferred Date
              </label>
              <input
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              placeholder="Your Full Name"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <input
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="Mobile Number or Email"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
          </div>

          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preferred time, address (for house blessing), or short details for Pastor..."
            className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
          />

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-2.5 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Submit Appointment Request
          </button>
        </form>
      )}

      {bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-10 text-center">
          <CalendarCheck className="mx-auto h-8 w-8 text-[#e5b454]/70" />
          <p className="mt-2 text-sm font-bold text-white">No pastoral bookings yet</p>
          <p className="mt-1 text-xs text-slate-400">
            {user
              ? "Click Book Appointment above to request a schedule with your church pastors."
              : "Sign in to submit or track your pastoral care appointments."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="space-y-3 rounded-2xl border border-white/10 bg-[#141821] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#e5b454]">
                      {TYPE_LABEL_MAP[b.bookingType] || b.bookingType}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        b.status === "CONFIRMED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : b.status === "COMPLETED"
                            ? "bg-sky-500/20 text-sky-300"
                            : b.status === "DECLINED"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-400/20 text-amber-300"
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-white">
                    {b.requesterName}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Preferred Date:{" "}
                    <strong className="text-slate-200">{b.preferredDate}</strong>
                    {b.contactInfo ? ` • ${b.contactInfo}` : ""}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <Clock className="h-3 w-3" /> {formatDate(b.createdAt)}
                </span>
              </div>

              {b.notes && (
                <p className="rounded-xl bg-[#0b0e15] p-3 text-xs text-slate-300">
                  {b.notes}
                </p>
              )}

              {canManage && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {b.status !== "CONFIRMED" && (
                    <button
                      disabled={busyId === b.id}
                      onClick={() => handleStatusUpdate(b.id, "CONFIRMED")}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-[#090b10] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                    </button>
                  )}
                  {b.status !== "COMPLETED" && (
                    <button
                      disabled={busyId === b.id}
                      onClick={() => handleStatusUpdate(b.id, "COMPLETED")}
                      className="inline-flex items-center gap-1 rounded-xl bg-sky-500/20 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/30 disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                  )}
                  {b.status !== "DECLINED" && (
                    <button
                      disabled={busyId === b.id}
                      onClick={() => handleStatusUpdate(b.id, "DECLINED")}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 px-3 py-1.5 text-[11px] font-bold text-rose-400 hover:bg-rose-500/15 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Decline
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

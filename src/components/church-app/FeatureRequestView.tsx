"use client";

import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
} from "lucide-react";
import { CUSTOM_MODULE_CATALOG } from "@/lib/custom-modules";
import { formatDate } from "@/lib/format";
import { AppScreen, ChurchInfo, FeatureRequestItem } from "./types";

interface FeatureRequestViewProps {
  church: ChurchInfo;
  requests: FeatureRequestItem[];
  onNavigate: (screen: AppScreen) => void;
  onRequestsChange: (next: FeatureRequestItem[]) => void;
}

const STATUS_BADGE: Record<string, string> = {
  NEW: "bg-amber-400/20 text-amber-300",
  REVIEWING: "bg-sky-500/20 text-sky-300",
  IN_PROGRESS: "bg-purple-500/20 text-purple-300",
  DELIVERED: "bg-emerald-500/20 text-emerald-300",
  DECLINED: "bg-rose-500/20 text-rose-300",
};

export function FeatureRequestView({
  church,
  requests,
  onNavigate,
  onRequestsChange,
}: FeatureRequestViewProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<
    "CUSTOM_FEATURE" | "INTEGRATION" | "BRANDING" | "IMPROVEMENT"
  >("CUSTOM_FEATURE");
  const [priority, setPriority] = useState<"NORMAL" | "URGENT">("NORMAL");
  const [description, setDescription] = useState("");
  const [budgetNote, setBudgetNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/feature-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          priority,
          description,
          budgetNote: budgetNote || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit your request.");
      } else if (data.request) {
        onRequestsChange([data.request, ...requests]);
        setTitle("");
        setDescription("");
        setBudgetNote("");
        setNotice(
          "Request sent directly to the ChurchOne Developer / Super Admin! Once built or activated, it can be enabled exclusively for your church."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <button
        onClick={() => onNavigate("more")}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
      >
        <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Custom Features &amp; Add-Ons
      </button>

      {/* Active Custom Add-Ons for THIS Church */}
      <div className="space-y-3 rounded-3xl border border-white/10 bg-[#141821] p-5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#e5b454]" />
          <h3 className="text-sm font-extrabold text-white">
            Available Exclusive Add-Ons for {church.name}
          </h3>
        </div>
        <p className="text-xs text-slate-400">
          Need extra modules beyond {church.planTier}? Add-ons enabled for your church appear{" "}
          <strong className="text-white">only inside your church app</strong> without changing other churches.
        </p>

        <div className="grid gap-2.5">
          {CUSTOM_MODULE_CATALOG.map((mod) => {
            const active = church.customModules[mod.key];
            return (
              <div
                key={mod.key}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 ${
                  active
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-white/10 bg-[#0b0e15]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-extrabold text-white">{mod.label}</p>
                    <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#e5b454]">
                      {mod.suggestedAddonPrice}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{mod.description}</p>
                </div>
                {active ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[10px] font-extrabold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> ACTIVE
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(`Enable Add-On: ${mod.label}`);
                      setCategory("CUSTOM_FEATURE");
                      setDescription(
                        `Please activate the "${mod.label}" exclusive add-on for ${church.name}.`
                      );
                    }}
                    className="rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/10 px-3 py-1.5 text-[11px] font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20"
                  >
                    Request Add-On
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Submit Custom Suggestion / Upgrade Request */}
      <form
        onSubmit={handleSubmit}
        className="space-y-3.5 rounded-3xl border border-white/10 bg-[#141821] p-5"
      >
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="h-4 w-4 text-[#e5b454]" />
          <h3 className="text-sm font-extrabold text-white">
            Request a Custom Feature or Suggestion
          </h3>
        </div>
        <p className="text-xs text-slate-400">
          May kulang ba o gusto ninyo ipuno para sa inyong church system? I-send diri ug mo-reply ang Platform Admin.
        </p>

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

        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Feature Title (e.g., Kids Check-In Sticker, Custom Domain, Music Ministry Roster)"
          className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <select
            value={category}
            onChange={(e) =>
              setCategory(
                e.target.value as
                  | "CUSTOM_FEATURE"
                  | "INTEGRATION"
                  | "BRANDING"
                  | "IMPROVEMENT"
              )
            }
            className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
          >
            <option value="CUSTOM_FEATURE">Custom Module / Add-On</option>
            <option value="BRANDING">Custom Branding / Domain</option>
            <option value="INTEGRATION">External Integration (SMS / Email / Live)</option>
            <option value="IMPROVEMENT">General Suggestion / Improvement</option>
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as "NORMAL" | "URGENT")}
            className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
          >
            <option value="NORMAL">Normal Priority</option>
            <option value="URGENT">Urgent / Needed Soon</option>
          </select>
        </div>

        <textarea
          required
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe what you want added for your church, who will use it, and how it should work..."
          className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
        />

        <input
          type="text"
          value={budgetNote}
          onChange={(e) => setBudgetNote(e.target.value)}
          placeholder="Optional: Preferred add-on budget or target date (e.g., Ready for custom add-on)"
          className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
        />

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] py-3 text-xs font-extrabold text-[#090b10] disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          Submit Custom Request to Platform Admin
        </button>
      </form>

      {/* Submitted Requests History */}
      <div className="space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
          Your Church&apos;s Submitted Requests ({requests.length})
        </h3>
        {requests.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/15 bg-[#141821] p-6 text-center text-xs text-slate-400">
            No custom feature requests submitted yet.
          </p>
        ) : (
          requests.map((r) => (
            <div
              key={r.id}
              className="space-y-2 rounded-2xl border border-white/10 bg-[#141821] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-white">{r.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      STATUS_BADGE[r.status] || "bg-white/10 text-slate-300"
                    }`}
                  >
                    {r.status.replace("_", " ")}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {formatDate(r.createdAt)} • {r.submittedByName}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">{r.description}</p>
              {r.budgetNote && (
                <p className="text-[11px] text-slate-400">Note: {r.budgetNote}</p>
              )}
              {r.adminReply && (
                <div className="rounded-xl border border-[#e5b454]/30 bg-[#e5b454]/10 p-3 text-xs text-[#f6d992]">
                  <strong className="block text-[10px] uppercase tracking-wider text-[#e5b454]">
                    Platform Admin Reply:
                  </strong>
                  {r.adminReply}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

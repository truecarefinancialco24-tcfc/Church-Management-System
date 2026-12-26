"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  HeartHandshake,
  Loader2,
  Plus,
  Printer,
  Receipt,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  formatDate,
  PROVIDER_LABELS,
} from "@/lib/format";
import {
  ChurchInfo,
  DonationItem,
  ExpenseItem,
  GivingChannelItem,
  GivingFundItem,
} from "./types";

interface FinancesViewProps {
  church: ChurchInfo;
  userName: string;
  canManageFinance: boolean;
  channels: GivingChannelItem[];
  funds: GivingFundItem[];
  donations: DonationItem[];
  expenses: ExpenseItem[];
  onDonationsChange: (next: DonationItem[]) => void;
  onExpensesChange: (next: ExpenseItem[]) => void;
}

export function FinancesView({
  church,
  userName,
  canManageFinance,
  channels,
  funds,
  donations,
  expenses,
  onDonationsChange,
  onExpensesChange,
}: FinancesViewProps) {
  const [subTab, setSubTab] = useState<"overview" | "expenses" | "give" | "verify">(
    canManageFinance ? "overview" : "give"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Direct Give form
  const [selectedChannelId, setSelectedChannelId] = useState(channels[0]?.id || "");
  const [selectedFundId, setSelectedFundId] = useState(funds[0]?.id || "");
  const [amount, setAmount] = useState("");
  const [donorName, setDonorName] = useState(userName);
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [submittingGive, setSubmittingGive] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Expense form
  const [expTitle, setExpTitle] = useState("");
  const [expCategory, setExpCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>("MINISTRY");
  const [expAmount, setExpAmount] = useState("");
  const [expNotes, setExpNotes] = useState("");
  const [savingExp, setSavingExp] = useState(false);

  // Verify queue state
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const verifiedDonations = donations.filter((d) => d.status === "VERIFIED");
  const pendingDonations = donations.filter((d) => d.status === "PENDING");
  const totalIncome = verifiedDonations.reduce((acc, d) => acc + d.amount, 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);

  // Weekly Bar Chart buckets (W1..W5 over last 35 days)
  const now = Date.now();
  const weeklyTotals = [0, 0, 0, 0, 0];
  for (const d of verifiedDonations) {
    const daysAgo = Math.floor((now - new Date(d.createdAt).getTime()) / 86400000);
    if (daysAgo >= 0 && daysAgo < 35) {
      const idx = 4 - Math.min(4, Math.floor(daysAgo / 7));
      weeklyTotals[idx] += d.amount;
    }
  }
  const maxBar = Math.max(...weeklyTotals, 1000);

  // Category breakdown by Fund
  const fundTotals = funds.map((f) => ({
    ...f,
    total: verifiedDonations
      .filter((d) => d.fundId === f.id)
      .reduce((acc, d) => acc + d.amount, 0),
  }));

  function copyNumber(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleGiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingGive(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/donations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fundId: selectedFundId,
          channelId: selectedChannelId,
          donorName: donorName || userName,
          amount: parseFloat(amount),
          referenceNo: referenceNo || undefined,
          notes: notes || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.donation) {
        onDonationsChange([
          {
            id: data.donation.id,
            donorName: data.donation.donorName,
            amount: data.donation.amount,
            currency: data.donation.currency,
            referenceNo: data.donation.referenceNo,
            proofUrl: data.donation.proofUrl,
            notes: data.donation.notes,
            status: data.donation.status,
            receiptNo: data.donation.receiptNo,
            createdAt: data.donation.createdAt,
            fundId: data.donation.fund.id,
            fundName: data.donation.fund.name,
            channelLabel: data.donation.channel.label,
            membershipId: data.donation.membershipId,
          },
          ...donations,
        ]);
        setAmount("");
        setReferenceNo("");
        setNotes("");
        setFeedback(
          `Recorded! Sent directly to ${church.name}'s Treasurer for verification & digital receipt.`
        );
      }
    } finally {
      setSubmittingGive(false);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setSavingExp(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: expTitle,
          category: expCategory,
          amount: parseFloat(expAmount),
          notes: expNotes || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.expense) {
        onExpensesChange([
          {
            id: data.expense.id,
            title: data.expense.title,
            category: data.expense.category,
            amount: data.expense.amount,
            expenseDate: data.expense.expenseDate,
            notes: data.expense.notes,
            recordedByName: data.expense.recordedBy?.fullName ?? userName,
          },
          ...expenses,
        ]);
        setExpTitle("");
        setExpAmount("");
        setExpNotes("");
      }
    } finally {
      setSavingExp(false);
    }
  }

  async function handleVerify(id: string, status: "VERIFIED" | "REJECTED") {
    setVerifyingId(id);
    try {
      const res = await fetch(
        `/api/churches/${church.slug}/giving/donations/${id}/verify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      const data = await res.json();
      if (res.ok && data.donation) {
        onDonationsChange(
          donations.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: data.donation.status,
                  receiptNo: data.donation.receiptNo,
                }
              : d
          )
        );
      }
    } finally {
      setVerifyingId(null);
    }
  }

  function handleExportFinancesCsv() {
    const incomeRows = donations.map((d) => [
      d.createdAt.slice(0, 10),
      "INCOME",
      d.fundName,
      d.donorName,
      d.channelLabel,
      d.referenceNo || "",
      d.receiptNo || "",
      d.status,
      d.amount,
    ]);
    const expenseRows = expenses.map((e) => [
      e.expenseDate.slice(0, 10),
      "EXPENSE",
      e.category,
      e.title,
      e.recordedByName || "",
      "",
      "",
      "RECORDED",
      -Math.abs(e.amount),
    ]);
    downloadCsv(
      `${church.slug}-finances-ledger`,
      [
        "Date",
        "Type",
        "Category / Fund",
        "Donor / Description",
        "Channel / Recorder",
        "Reference No.",
        "Receipt No.",
        "Status",
        "Amount (PHP)",
      ],
      [...incomeRows, ...expenseRows]
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            {canManageFinance ? "Finances" : "Direct Giving"}
          </h2>
          {!canManageFinance && (
            <p className="text-[11px] text-slate-400">
              Church treasury totals &amp; expenses are private to the Senior Pastor &amp; Finance Team.
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 no-print">
          {canManageFinance && (
            <>
              <button
                onClick={handleExportFinancesCsv}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#141821] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
              >
                <Download className="h-3.5 w-3.5 text-[#e5b454]" />
                CSV
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#141821] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-[#e5b454]/50"
              >
                <Printer className="h-3.5 w-3.5 text-[#e5b454]" />
                Print
              </button>
            </>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-400">
            <ShieldCheck className="h-3 w-3" />
            Direct to {church.name}
          </span>
        </div>
      </div>

      {/* Income vs Expenses Dual Cards (Mockup Screen 8) */}
      {canManageFinance && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-gradient-to-br from-[#128a53] to-[#0b6139] p-4 text-white shadow-lg">
            <p className="text-xs font-semibold text-emerald-100">Total Income</p>
            <p className="mt-1.5 text-xl font-extrabold sm:text-2xl">
              {formatCurrency(totalIncome)}
            </p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#b43043] to-[#821f2e] p-4 text-white shadow-lg">
            <p className="text-xs font-semibold text-rose-100">Total Expenses</p>
            <p className="mt-1.5 text-xl font-extrabold sm:text-2xl">
              {formatCurrency(totalExpenses)}
            </p>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {canManageFinance && (
          <button
            onClick={() => setSubTab("overview")}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              subTab === "overview"
                ? "bg-[#e5b454] text-[#090b10]"
                : "border border-white/10 bg-[#141821] text-slate-300"
            }`}
          >
            Tithes &amp; Offerings
          </button>
        )}
        <button
          onClick={() => setSubTab("give")}
          className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
            subTab === "give"
              ? "bg-[#e5b454] text-[#090b10]"
              : "border border-white/10 bg-[#141821] text-slate-300"
          }`}
        >
          Give Directly
        </button>
        {canManageFinance && (
          <>
            <button
              onClick={() => setSubTab("expenses")}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subTab === "expenses"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#141821] text-slate-300"
              }`}
            >
              Expenses
            </button>
            <button
              onClick={() => setSubTab("verify")}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subTab === "verify"
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#141821] text-slate-300"
              }`}
            >
              Verify Queue ({pendingDonations.length})
            </button>
          </>
        )}
      </div>

      {/* OVERVIEW: Weekly Bar Chart + Category Breakdown (Mockup Screen 8) */}
      {subTab === "overview" && canManageFinance && (
        <div className="space-y-4">
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-5">
            <p className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-400">
              Weekly Giving Trend (Last 5 Weeks)
            </p>
            <div className="flex h-36 items-end justify-between gap-3 px-2">
              {weeklyTotals.map((val, idx) => {
                const heightPct = Math.max(8, Math.round((val / maxBar) * 100));
                return (
                  <div key={idx} className="flex flex-1 flex-col items-center gap-2">
                    <span className="text-[10px] font-semibold text-slate-400">
                      {val > 0 ? `₱${Math.round(val / 1000)}k` : "₱0"}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center">
                      <div
                        className="w-7 rounded-t-lg bg-gradient-to-t from-[#b88428] to-[#f0c76e] transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">
                      W{idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#141821] p-4 space-y-2">
            {fundTotals.map((f, idx) => {
              const dotColors = ["#10b981", "#e5b454", "#f43f5e", "#3b82f6", "#a855f7"];
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0d1017] px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: dotColors[idx % dotColors.length] }}
                    />
                    <span className="text-sm font-bold text-white">{f.name}</span>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-[#e5b454]">
                    {formatCurrency(f.total)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DIRECT GIVE (Church's Own Accounts + Log Giving) */}
      {subTab === "give" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
            <strong>100% Directa sa Account sa {church.name}:</strong> Transfer directly to
            our official church account below, then submit your reference number for your
            official digital receipt.
          </div>

          {/* Church Direct Accounts */}
          <div className="space-y-2.5">
            {channels.map((ch) => (
              <div
                key={ch.id}
                onClick={() => setSelectedChannelId(ch.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  selectedChannelId === ch.id
                    ? "border-[#e5b454] bg-[#1a1f2b]"
                    : "border-white/10 bg-[#141821]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#e5b454]/15 px-2 py-0.5 text-[10px] font-bold text-[#e5b454]">
                    {PROVIDER_LABELS[ch.provider] || ch.provider}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyNumber(ch.accountNumber, ch.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0b0e15] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    {copiedId === ch.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy No.
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 text-sm font-bold text-white">{ch.label}</p>
                <p className="text-xs text-slate-400">{ch.accountName}</p>
                <p className="mt-1 font-mono text-base font-extrabold text-[#e5b454]">
                  {ch.accountNumber}
                </p>
              </div>
            ))}
          </div>

          {/* Log Giving Form */}
          <form
            onSubmit={handleGiveSubmit}
            className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-3"
          >
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <HeartHandshake className="h-4 w-4 text-[#e5b454]" />
              Log Direct Transfer (Get Digital Receipt)
            </h3>

            {feedback && (
              <p className="rounded-xl bg-emerald-500/15 p-3 text-xs text-emerald-300">
                {feedback}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={selectedFundId}
                onChange={(e) => setSelectedFundId(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs font-semibold text-white"
              >
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount (PHP)"
                className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="Donor Name"
                className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
              />
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="GCash / Bank Ref No."
                className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Note / Prayer (Optional)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
            />

            <button
              type="submit"
              disabled={submittingGive || channels.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] py-3 text-sm font-extrabold text-[#090b10] disabled:opacity-50"
            >
              {submittingGive ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Receipt className="h-4 w-4" />
              )}
              Submit Giving Record
            </button>
          </form>
        </div>
      )}

      {/* EXPENSES TAB */}
      {subTab === "expenses" && canManageFinance && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddExpense}
            className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-3"
          >
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Plus className="h-4 w-4 text-rose-400" /> Record Church Expense
            </h3>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Expense description (e.g., Sound System Cables)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(
                    e.target.value as (typeof EXPENSE_CATEGORIES)[number]
                  )
                }
                className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount (PHP)"
                className="rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-sm font-bold text-white outline-none"
              />
            </div>
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none"
            />
            <button
              type="submit"
              disabled={savingExp}
              className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white hover:bg-rose-500"
            >
              {savingExp ? "Saving..." : "Record Expense"}
            </button>
          </form>

          <div className="space-y-2">
            {expenses.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#141821] p-4"
              >
                <div>
                  <p className="text-sm font-bold text-white">{ex.title}</p>
                  <p className="text-[11px] text-slate-400">
                    {ex.category} • {formatDate(ex.expenseDate)}
                  </p>
                </div>
                <span className="font-mono text-sm font-extrabold text-rose-400">
                  -{formatCurrency(ex.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VERIFY QUEUE TAB */}
      {subTab === "verify" && canManageFinance && (
        <div className="space-y-2.5">
          {donations.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl border border-white/10 bg-[#141821] p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-extrabold text-white">
                    {formatCurrency(d.amount)} •{" "}
                    <span className="text-[#e5b454]">{d.fundName}</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {d.donorName} via {d.channelLabel}
                    {d.referenceNo ? ` • Ref: ${d.referenceNo}` : ""}
                  </p>
                </div>
                {d.status === "VERIFIED" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> {d.receiptNo || "Verified"}
                  </span>
                ) : d.status === "REJECTED" ? (
                  <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-400">
                    Rejected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    <Clock className="h-3 w-3" /> Pending
                  </span>
                )}
              </div>

              {d.status === "PENDING" && (
                <div className="flex gap-2 pt-1">
                  <button
                    disabled={verifyingId === d.id}
                    onClick={() => handleVerify(d.id, "VERIFIED")}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-[#090b10]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify &amp; Issue Receipt
                  </button>
                  <button
                    disabled={verifyingId === d.id}
                    onClick={() => handleVerify(d.id, "REJECTED")}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 px-3 py-2 text-xs font-bold text-rose-400"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import {
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  HeartHandshake,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Printer,
  Receipt,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
  XCircle,
} from "lucide-react";

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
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
  isOwner?: boolean;
  channels: GivingChannelItem[];
  funds: GivingFundItem[];
  donations: DonationItem[];
  expenses: ExpenseItem[];
  onDonationsChange: (next: DonationItem[]) => void;
  onExpensesChange: (next: ExpenseItem[]) => void;
  onFinanceLockChange?: (hasPassword: boolean) => void;
}

export function FinancesView({
  church,
  userName,
  canManageFinance,
  isOwner = false,
  channels,
  funds,
  donations,
  expenses,
  onDonationsChange,
  onExpensesChange,
  onFinanceLockChange,
}: FinancesViewProps) {
  const [subTab, setSubTab] = useState<"overview" | "expenses" | "give" | "verify">(
    canManageFinance ? "overview" : "give"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Finance Vault Password Lock state
  const [vaultUnlocked, setVaultUnlocked] = useState(!church.hasFinancePassword);
  const [unlockInput, setUnlockInput] = useState("");
  const [showVaultPass, setShowVaultPass] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [viewingPublicGiveOnly, setViewingPublicGiveOnly] = useState(false);

  // Senior Pastor Set / Update Finance Password Modal
  const [showLockModal, setShowLockModal] = useState(false);
  const [currentLockPass, setCurrentLockPass] = useState("");
  const [newLockPass, setNewLockPass] = useState("");
  const [confirmLockPass, setConfirmLockPass] = useState("");
  const [savingLock, setSavingLock] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  // Direct Give form
  const [selectedChannelId, setSelectedChannelId] = useState(channels[0]?.id || "");
  const [selectedFundId, setSelectedFundId] = useState(funds[0]?.id || "");
  const [amount, setAmount] = useState("");
  const [donorName, setDonorName] = useState(userName);
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [submittingGive, setSubmittingGive] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Personal / Cash Tithes & Offering form (Finance Team / Pastor)
  const existingCashChannel = channels.find(
    (c) => c.provider === "CASH" || c.label.toLowerCase().includes("cash")
  );
  const [cashFundId, setCashFundId] = useState(funds[0]?.id || "");
  const [cashChannelId, setCashChannelId] = useState(
    existingCashChannel?.id || "__CASH__"
  );
  const [cashDonorName, setCashDonorName] = useState("");
  const [cashAmount, setCashAmount] = useState("");
  const [cashDate, setCashDate] = useState(getLocalTodayIso);
  const [cashNotes, setCashNotes] = useState("");
  const [savingCash, setSavingCash] = useState(false);
  const [cashFeedback, setCashFeedback] = useState<string | null>(null);
  const [cashError, setCashError] = useState<string | null>(null);

  // Edit / Delete Donation modal state
  const [editingDonation, setEditingDonation] = useState<DonationItem | null>(null);
  const [editDonDonor, setEditDonDonor] = useState("");
  const [editDonAmount, setEditDonAmount] = useState("");
  const [editDonFundId, setEditDonFundId] = useState("");
  const [editDonChannelId, setEditDonChannelId] = useState("");
  const [editDonDate, setEditDonDate] = useState("");
  const [editDonRef, setEditDonRef] = useState("");
  const [editDonNotes, setEditDonNotes] = useState("");
  const [savingDonEdit, setSavingDonEdit] = useState(false);
  const [deletingDonId, setDeletingDonId] = useState<string | null>(null);

  // Expense form
  const [expTitle, setExpTitle] = useState("");
  const [expCategory, setExpCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>("MINISTRY");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(getLocalTodayIso);
  const [expNotes, setExpNotes] = useState("");
  const [savingExp, setSavingExp] = useState(false);

  // Edit / Delete Expense modal state
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [editExpTitle, setEditExpTitle] = useState("");
  const [editExpCategory, setEditExpCategory] =
    useState<(typeof EXPENSE_CATEGORIES)[number]>("MINISTRY");
  const [editExpAmount, setEditExpAmount] = useState("");
  const [editExpDate, setEditExpDate] = useState("");
  const [editExpNotes, setEditExpNotes] = useState("");
  const [savingExpEdit, setSavingExpEdit] = useState(false);
  const [deletingExpId, setDeletingExpId] = useState<string | null>(null);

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

  async function handleAddCashOffering(e: React.FormEvent) {
    e.preventDefault();
    setSavingCash(true);
    setCashFeedback(null);
    setCashError(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/donations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fundId: cashFundId || funds[0]?.id,
          channelId: cashChannelId || "__CASH__",
          donorName: cashDonorName.trim() || "Personal / Cash Offering",
          amount: parseFloat(cashAmount),
          notes: cashNotes.trim() || undefined,
          isInPersonCash: true,
          receivedDate: cashDate || getLocalTodayIso(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCashError(data.error || "Could not record offering.");
      } else if (data.donation) {
        const created: DonationItem = {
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
        };
        const nextList = [created, ...donations].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        onDonationsChange(nextList);
        setCashDonorName("");
        setCashAmount("");
        setCashNotes("");
        setCashFeedback(
          `Saved! ${formatCurrency(created.amount)} (${created.fundName}) received on ${formatDate(created.createdAt)}.`
        );
        setTimeout(() => setCashFeedback(null), 4000);
      }
    } finally {
      setSavingCash(false);
    }
  }

  function openEditDonation(d: DonationItem) {
    setEditingDonation(d);
    setEditDonDonor(d.donorName);
    setEditDonAmount(String(d.amount));
    setEditDonFundId(d.fundId);
    const matchedCh = channels.find((c) => c.label === d.channelLabel);
    setEditDonChannelId(matchedCh?.id || "");
    setEditDonDate(d.createdAt.slice(0, 10));
    setEditDonRef(d.referenceNo || "");
    setEditDonNotes(d.notes || "");
  }

  async function handleSaveDonationEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDonation) return;
    setSavingDonEdit(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/donations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donationId: editingDonation.id,
          donorName: editDonDonor.trim(),
          amount: parseFloat(editDonAmount),
          fundId: editDonFundId || undefined,
          channelId: editDonChannelId || undefined,
          receivedDate: editDonDate || undefined,
          referenceNo: editDonRef.trim() || null,
          notes: editDonNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.donation) {
        const nextList = donations
          .map((d) =>
            d.id === editingDonation.id
              ? {
                  ...d,
                  donorName: data.donation.donorName,
                  amount: data.donation.amount,
                  fundId: data.donation.fund.id,
                  fundName: data.donation.fund.name,
                  channelLabel: data.donation.channel.label,
                  referenceNo: data.donation.referenceNo,
                  notes: data.donation.notes,
                  createdAt: data.donation.createdAt,
                }
              : d
          )
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        onDonationsChange(nextList);
        setEditingDonation(null);
      }
    } finally {
      setSavingDonEdit(false);
    }
  }

  async function handleDeleteDonation(d: DonationItem) {
    if (
      !window.confirm(
        `Delete giving record "${d.donorName}" (${formatCurrency(d.amount)})?`
      )
    ) {
      return;
    }
    setDeletingDonId(d.id);
    try {
      const res = await fetch(
        `/api/churches/${church.slug}/giving/donations?donationId=${encodeURIComponent(d.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onDonationsChange(donations.filter((item) => item.id !== d.id));
      }
    } finally {
      setDeletingDonId(null);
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
          expenseDate: expDate || getLocalTodayIso(),
          notes: expNotes || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.expense) {
        const created: ExpenseItem = {
          id: data.expense.id,
          title: data.expense.title,
          category: data.expense.category,
          amount: data.expense.amount,
          expenseDate: data.expense.expenseDate,
          notes: data.expense.notes,
          recordedByName: data.expense.recordedBy?.fullName ?? userName,
        };
        const nextList = [created, ...expenses].sort(
          (a, b) =>
            new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime()
        );
        onExpensesChange(nextList);
        setExpTitle("");
        setExpAmount("");
        setExpNotes("");
      }
    } finally {
      setSavingExp(false);
    }
  }

  function openEditExpense(ex: ExpenseItem) {
    setEditingExpense(ex);
    setEditExpTitle(ex.title);
    setEditExpCategory(
      (EXPENSE_CATEGORIES.includes(
        ex.category as (typeof EXPENSE_CATEGORIES)[number]
      )
        ? ex.category
        : "OTHERS") as (typeof EXPENSE_CATEGORIES)[number]
    );
    setEditExpAmount(String(ex.amount));
    setEditExpDate(ex.expenseDate.slice(0, 10));
    setEditExpNotes(ex.notes || "");
  }

  async function handleSaveExpenseEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingExpense) return;
    setSavingExpEdit(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/expenses`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expenseId: editingExpense.id,
          title: editExpTitle.trim(),
          category: editExpCategory,
          amount: parseFloat(editExpAmount),
          expenseDate: editExpDate || undefined,
          notes: editExpNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.expense) {
        const nextList = expenses
          .map((item) =>
            item.id === editingExpense.id
              ? {
                  ...item,
                  title: data.expense.title,
                  category: data.expense.category,
                  amount: data.expense.amount,
                  expenseDate: data.expense.expenseDate,
                  notes: data.expense.notes,
                }
              : item
          )
          .sort(
            (a, b) =>
              new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime()
          );
        onExpensesChange(nextList);
        setEditingExpense(null);
      }
    } finally {
      setSavingExpEdit(false);
    }
  }

  async function handleDeleteExpense(ex: ExpenseItem) {
    if (
      !window.confirm(
        `Delete expense "${ex.title}" (${formatCurrency(ex.amount)})?`
      )
    ) {
      return;
    }
    setDeletingExpId(ex.id);
    try {
      const res = await fetch(
        `/api/churches/${church.slug}/giving/expenses?expenseId=${encodeURIComponent(ex.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onExpensesChange(expenses.filter((item) => item.id !== ex.id));
      }
    } finally {
      setDeletingExpId(null);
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

  async function handleUnlockVault(e: React.FormEvent) {
    e.preventDefault();
    setUnlocking(true);
    setUnlockError(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UNLOCK", password: unlockInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUnlockError(data.error || "Incorrect Finance Vault password.");
      } else {
        setVaultUnlocked(true);
        setUnlockInput("");
        setViewingPublicGiveOnly(false);
      }
    } finally {
      setUnlocking(false);
    }
  }

  async function handleSetFinancePassword(e: React.FormEvent) {
    e.preventDefault();
    setLockError(null);
    if (newLockPass.length < 4) {
      setLockError("Finance password must be at least 4 characters.");
      return;
    }
    if (newLockPass !== confirmLockPass) {
      setLockError("Passwords do not match.");
      return;
    }
    setSavingLock(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SET_PASSWORD",
          password: newLockPass,
          ...(church.hasFinancePassword
            ? { currentPassword: currentLockPass }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLockError(data.error || "Could not save Finance password.");
      } else {
        onFinanceLockChange?.(true);
        setVaultUnlocked(true);
        setCurrentLockPass("");
        setNewLockPass("");
        setConfirmLockPass("");
        setShowLockModal(false);
        setLockNotice("Finance Vault password active! Finances are now locked with your password.");
        setTimeout(() => setLockNotice(null), 4000);
      }
    } finally {
      setSavingLock(false);
    }
  }

  async function handleRemoveFinancePassword() {
    if (!currentLockPass) {
      setLockError("Enter your current Finance password first to remove the lock.");
      return;
    }
    setSavingLock(true);
    setLockError(null);
    try {
      const res = await fetch(`/api/churches/${church.slug}/giving/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REMOVE_PASSWORD",
          currentPassword: currentLockPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLockError(data.error || "Could not remove Finance password.");
      } else {
        onFinanceLockChange?.(false);
        setVaultUnlocked(true);
        setCurrentLockPass("");
        setNewLockPass("");
        setConfirmLockPass("");
        setShowLockModal(false);
        setLockNotice("Finance Vault password removed.");
        setTimeout(() => setLockNotice(null), 3500);
      }
    } finally {
      setSavingLock(false);
    }
  }

  // FINANCE VAULT PASSWORD GATE (Blocks totals, expenses & ledger until unlocked!)
  if (
    canManageFinance &&
    church.hasFinancePassword &&
    !vaultUnlocked &&
    !viewingPublicGiveOnly
  ) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-4">
        <div className="rounded-3xl border border-[#e5b454]/40 bg-gradient-to-b from-[#1a160f] to-[#141821] p-6 text-center shadow-2xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e5b454]/15 text-[#e5b454] ring-1 ring-[#e5b454]/40">
            <Lock className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Church Finance Vault Locked
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Enter the <strong className="text-[#e5b454]">{church.name}</strong> Finance Password to view income, expenses, giving records, and verification controls.
            </p>
          </div>

          {unlockError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {unlockError}
            </div>
          )}

          <form onSubmit={handleUnlockVault} className="space-y-3">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type={showVaultPass ? "text" : "password"}
                required
                autoFocus
                value={unlockInput}
                onChange={(e) => setUnlockInput(e.target.value)}
                placeholder="Enter Finance Password..."
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] py-3 pl-10 pr-10 text-sm text-white outline-none focus:border-[#e5b454]"
              />
              <button
                type="button"
                onClick={() => setShowVaultPass(!showVaultPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showVaultPass ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={unlocking}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] py-3 text-sm font-extrabold text-[#090b10] shadow-md hover:brightness-110 disabled:opacity-50"
            >
              {unlocking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
              Unlock Church Finances
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setViewingPublicGiveOnly(true);
              setSubTab("give");
            }}
            className="text-xs font-bold text-slate-400 hover:text-[#e5b454]"
          >
            Just sending a Tithe/Offering? Open Direct Giving →
          </button>
        </div>
      </div>
    );
  }

  const showTreasuryControls =
    canManageFinance && (!church.hasFinancePassword || vaultUnlocked);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            {showTreasuryControls ? "Finances" : "Direct Giving"}
          </h2>
          {!showTreasuryControls && (
            <p className="text-[11px] text-slate-400">
              {canManageFinance
                ? "Finance Vault is locked — tap Unlock Vault to view totals & expenses."
                : "Church treasury totals & expenses are private to the Senior Pastor & Finance Team."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          {canManageFinance && church.hasFinancePassword && !vaultUnlocked && (
            <button
              onClick={() => setViewingPublicGiveOnly(false)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Unlock className="h-3.5 w-3.5" />
              Unlock Vault
            </button>
          )}
          {showTreasuryControls && isOwner && (
            <button
              onClick={() => {
                setLockError(null);
                setCurrentLockPass("");
                setNewLockPass("");
                setConfirmLockPass("");
                setShowLockModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#e5b454]/45 bg-[#e5b454]/15 px-2.5 py-1.5 text-xs font-extrabold text-[#e5b454] hover:bg-[#e5b454]/25"
            >
              <Lock className="h-3.5 w-3.5" />
              {church.hasFinancePassword ? "Finance Password" : "Set Finance Password"}
            </button>
          )}
          {showTreasuryControls && church.hasFinancePassword && (
            <button
              onClick={() => setVaultUnlocked(false)}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
              title="Lock Finance Vault now"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </button>
          )}
          {showTreasuryControls && (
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

      {lockNotice && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300">
          {lockNotice}
        </div>
      )}

      {/* SENIOR PASTOR SET / CHANGE FINANCE VAULT PASSWORD MODAL */}
      {showLockModal && isOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSetFinancePassword}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-[#e5b454]/40 bg-[#121620] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Lock className="h-4 w-4 text-[#e5b454]" />
                {church.hasFinancePassword
                  ? "Update Finance Vault Password"
                  : "Set Finance Vault Password"}
              </h3>
              <button
                type="button"
                onClick={() => setShowLockModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Protect {church.name}&apos;s Tithes, Offerings, Expenses &amp; Financial Ledger with a separate Finance Password known only to you and authorized Treasurers.
            </p>
            {lockError && (
              <div className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
                {lockError}
              </div>
            )}
            {church.hasFinancePassword && (
              <input
                type="password"
                required
                value={currentLockPass}
                onChange={(e) => setCurrentLockPass(e.target.value)}
                placeholder="Current Finance Password *"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            )}
            <input
              type="password"
              required
              minLength={4}
              value={newLockPass}
              onChange={(e) => setNewLockPass(e.target.value)}
              placeholder="New Finance Password (min 4 characters) *"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
            />
            <input
              type="password"
              required
              minLength={4}
              value={confirmLockPass}
              onChange={(e) => setConfirmLockPass(e.target.value)}
              placeholder="Confirm New Finance Password *"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
            />
            <button
              type="submit"
              disabled={savingLock}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10]"
            >
              {savingLock && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Finance Password
            </button>
            {church.hasFinancePassword && (
              <button
                type="button"
                disabled={savingLock}
                onClick={handleRemoveFinancePassword}
                className="w-full rounded-xl border border-rose-500/35 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
              >
                Remove Finance Password Lock
              </button>
            )}
          </form>
        </div>
      )}

      {/* Income vs Expenses Dual Cards (Mockup Screen 8) */}
      {showTreasuryControls && (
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
        {showTreasuryControls && (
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
        {showTreasuryControls && (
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

      {/* OVERVIEW: Personal/Cash Entry + Weekly Bar Chart + Category Breakdown + Editable Ledger */}
      {subTab === "overview" && showTreasuryControls && (
        <div className="space-y-4">
          {/* RECORD PERSONAL / CASH TITHES & OFFERING FORM */}
          <form
            onSubmit={handleAddCashOffering}
            className="rounded-3xl border border-emerald-500/35 bg-gradient-to-b from-[#112019] to-[#141821] p-5 space-y-3 no-print"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Banknote className="h-4 w-4 text-emerald-400" />
                Record Personal / Cash Tithes &amp; Offering
              </h3>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                Auto-Verified Cash Record
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Para sa tanang personal / cash nga tithes ug offerings sa church service. Butangi ug petsa kung kanus-a nadawat — pwede usab ma-edit anytime sa ubos.
            </p>

            {cashFeedback && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
                {cashFeedback}
              </div>
            )}
            {cashError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200">
                {cashError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <Calendar className="h-3 w-3 text-[#e5b454]" />
                  Date Received (Petsa Nadawat) *
                </label>
                <input
                  type="date"
                  required
                  value={cashDate}
                  onChange={(e) => setCashDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Fund / Category *
                </label>
                <select
                  value={cashFundId}
                  onChange={(e) => setCashFundId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
                >
                  {funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Giver Name / Offering Label *
                </label>
                <input
                  type="text"
                  required
                  value={cashDonorName}
                  onChange={(e) => setCashDonorName(e.target.value)}
                  placeholder="e.g., Sunday Cash Offering / Member Name"
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Amount Received (PHP) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2.5 text-sm font-extrabold text-emerald-300 outline-none focus:border-[#e5b454]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Receiving Method
                </label>
                <select
                  value={cashChannelId}
                  onChange={(e) => setCashChannelId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                >
                  {!existingCashChannel && (
                    <option value="__CASH__">💵 Cash / In-Person Offering</option>
                  )}
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.provider === "CASH" ? "💵 " : ""}
                      {ch.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  placeholder="e.g., 1st Service Basket, Envelope #5"
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCash || funds.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3 text-xs font-extrabold text-[#06130d] shadow-md hover:brightness-110 disabled:opacity-50"
            >
              {savingCash ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Save Personal / Cash Tithe &amp; Offering
            </button>
          </form>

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

          {/* EDITABLE TITHES & OFFERINGS LEDGER */}
          <div className="rounded-3xl border border-white/10 bg-[#141821] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Tithes &amp; Offerings Records ({donations.length})
              </p>
              <span className="text-[10px] text-slate-400">
                Tap ✏️ to edit amount or date
              </span>
            </div>

            {donations.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
                No tithes or offerings recorded yet. Use the form above to add personal/cash offerings.
              </p>
            ) : (
              <div className="space-y-2">
                {donations.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-white/10 bg-[#0d1017] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-white">
                          {d.donorName}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                          <span className="font-bold text-[#e5b454]">
                            {d.fundName}
                          </span>
                          <span>• {d.channelLabel}</span>
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <Calendar className="h-3 w-3" />
                            Received: {formatDate(d.createdAt)}
                          </span>
                        </p>
                        {d.notes && (
                          <p className="mt-0.5 text-[11px] italic text-slate-400">
                            &ldquo;{d.notes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-mono text-sm font-extrabold text-emerald-400">
                          +{formatCurrency(d.amount)}
                        </span>
                        <div className="flex items-center gap-1 no-print">
                          <button
                            type="button"
                            onClick={() => openEditDonation(d)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-[#e5b454] hover:text-[#e5b454]"
                            title="Edit tithe / offering"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={deletingDonId === d.id}
                            onClick={() => handleDeleteDonation(d)}
                            className="inline-flex items-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            title="Delete record"
                          >
                            {deletingDonId === d.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {d.status === "VERIFIED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          {d.receiptNo || "Verified"}
                        </span>
                      ) : d.status === "REJECTED" ? (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                          Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          <Clock className="h-2.5 w-2.5" />
                          Pending Verification
                        </span>
                      )}
                      {d.referenceNo && (
                        <span className="font-mono text-[10px] text-slate-500">
                          Ref: {d.referenceNo}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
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
      {subTab === "expenses" && showTreasuryControls && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddExpense}
            className="rounded-3xl border border-white/10 bg-[#141821] p-5 space-y-3 no-print"
          >
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Plus className="h-4 w-4 text-rose-400" /> Record Church Expense
            </h3>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Expense description (e.g., Sound System Cables, Electric Bill)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <Calendar className="h-3 w-3 text-rose-400" />
                  Date Spent (Petsa Nagasto) *
                </label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Category
                </label>
                <select
                  value={expCategory}
                  onChange={(e) =>
                    setExpCategory(
                      e.target.value as (typeof EXPENSE_CATEGORIES)[number]
                    )
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-xs text-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Amount (PHP) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[#e5b454]"
                />
              </div>
            </div>
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Notes / Official Receipt No. (optional)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
            />
            <button
              type="submit"
              disabled={savingExp}
              className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {savingExp ? "Saving..." : "Record Expense"}
            </button>
          </form>

          <div className="space-y-2">
            {expenses.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
                No expenses recorded yet.
              </p>
            ) : (
              expenses.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-[#141821] p-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">{ex.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-300">
                        {ex.category}
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <Calendar className="h-3 w-3" />
                        Spent: {formatDate(ex.expenseDate)}
                      </span>
                    </p>
                    {ex.notes && (
                      <p className="mt-0.5 text-[11px] italic text-slate-400">
                        &ldquo;{ex.notes}&rdquo;
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="font-mono text-sm font-extrabold text-rose-400">
                      -{formatCurrency(ex.amount)}
                    </span>
                    <div className="flex items-center gap-1 no-print">
                      <button
                        type="button"
                        onClick={() => openEditExpense(ex)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-[#e5b454] hover:text-[#e5b454]"
                        title="Edit expense"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingExpId === ex.id}
                        onClick={() => handleDeleteExpense(ex)}
                        className="inline-flex items-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                        title="Delete expense"
                      >
                        {deletingExpId === ex.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* VERIFY QUEUE TAB */}
      {subTab === "verify" && showTreasuryControls && (
        <div className="space-y-2.5">
          {donations.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl border border-white/10 bg-[#141821] p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-white">
                    {formatCurrency(d.amount)} •{" "}
                    <span className="text-[#e5b454]">{d.fundName}</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {d.donorName} via {d.channelLabel}
                    {d.referenceNo ? ` • Ref: ${d.referenceNo}` : ""}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-emerald-300">
                    <Calendar className="h-3 w-3" />
                    Received: {formatDate(d.createdAt)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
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
                  <button
                    type="button"
                    onClick={() => openEditDonation(d)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-[#e5b454] hover:text-[#e5b454]"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                </div>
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

      {/* EDIT TITHE / OFFERING MODAL */}
      {editingDonation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveDonationEdit}
            className="w-full max-w-md space-y-3 rounded-3xl border border-[#e5b454]/40 bg-[#121620] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Pencil className="h-4 w-4 text-[#e5b454]" />
                Edit Tithe / Offering
              </h3>
              <button
                type="button"
                onClick={() => setEditingDonation(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Date Received *
                </label>
                <input
                  type="date"
                  required
                  value={editDonDate}
                  onChange={(e) => setEditDonDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Amount (PHP) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={editDonAmount}
                  onChange={(e) => setEditDonAmount(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-sm font-extrabold text-emerald-300 outline-none focus:border-[#e5b454]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Giver Name / Offering Label *
              </label>
              <input
                type="text"
                required
                value={editDonDonor}
                onChange={(e) => setEditDonDonor(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Fund / Category
                </label>
                <select
                  value={editDonFundId}
                  onChange={(e) => setEditDonFundId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                >
                  {funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Method
                </label>
                <select
                  value={editDonChannelId}
                  onChange={(e) => setEditDonChannelId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white"
                >
                  <option value="">Keep ({editingDonation.channelLabel})</option>
                  {!existingCashChannel && (
                    <option value="__CASH__">💵 Cash / In-Person Offering</option>
                  )}
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Ref No. (Optional)
                </label>
                <input
                  type="text"
                  value={editDonRef}
                  onChange={(e) => setEditDonRef(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={editDonNotes}
                  onChange={(e) => setEditDonNotes(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingDonEdit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10] disabled:opacity-50"
            >
              {savingDonEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* EDIT EXPENSE MODAL */}
      {editingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveExpenseEdit}
            className="w-full max-w-md space-y-3 rounded-3xl border border-rose-500/40 bg-[#121620] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Pencil className="h-4 w-4 text-rose-400" />
                Edit Church Expense
              </h3>
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Expense Description *
              </label>
              <input
                type="text"
                required
                value={editExpTitle}
                onChange={(e) => setEditExpTitle(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Date Spent *
                </label>
                <input
                  type="date"
                  required
                  value={editExpDate}
                  onChange={(e) => setEditExpDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs font-bold text-white outline-none focus:border-[#e5b454]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                  Amount (PHP) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={editExpAmount}
                  onChange={(e) => setEditExpAmount(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-sm font-extrabold text-rose-300 outline-none focus:border-[#e5b454]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Category
              </label>
              <select
                value={editExpCategory}
                onChange={(e) =>
                  setEditExpCategory(
                    e.target.value as (typeof EXPENSE_CATEGORIES)[number]
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={editExpNotes}
                onChange={(e) => setEditExpNotes(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
              />
            </div>

            <button
              type="submit"
              disabled={savingExpEdit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-extrabold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {savingExpEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Expense Changes
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  Crown,
  HeartHandshake,
  Loader2,
  Palette,
  Sparkles,
  Upload,
} from "lucide-react";
import { ChurchEmblem } from "@/components/ChurchEmblem";
import { compressImageFile } from "@/lib/image-compress";
import {
  BillingCycle,
  buildPlans,
  computePlanPrice,
  PLAN_ORDER,
  PlanTier,
} from "@/lib/plans";
import type { PlatformPaymentSettings } from "@/components/church-app/types";

const COLOR_PRESETS = [
  { name: "Royal Gold", primary: "#e5b454", accent: "#10b981" },
  { name: "Emerald Grace", primary: "#10b981", accent: "#e5b454" },
  { name: "Sapphire Blue", primary: "#3b82f6", accent: "#e5b454" },
  { name: "Crimson Fire", primary: "#f43f5e", accent: "#e5b454" },
  { name: "Kingdom Violet", primary: "#8b5cf6", accent: "#e5b454" },
  { name: "Amber Harvest", primary: "#f97316", accent: "#10b981" },
];

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function CreateChurchFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialPlanParam = (searchParams.get("plan") || "BASIC").toUpperCase();
  const initialCycleParam = (searchParams.get("cycle") || "YEARLY").toUpperCase();

  const [user, setUser] = useState<{ id: string; fullName: string; email: string } | null>(
    null
  );
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagline, setTagline] = useState("Together for a Greater Harvest");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [serviceSchedule, setServiceSchedule] = useState("Sundays 9:00 AM & 5:00 PM");
  const [primaryColor, setPrimaryColor] = useState("#e5b454");
  const [accentColor, setAccentColor] = useState("#10b981");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [planTier, setPlanTier] = useState<PlanTier>(
    initialPlanParam === "PRO" || initialPlanParam === "ADVANCE"
      ? (initialPlanParam as PlanTier)
      : "BASIC"
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    initialCycleParam === "MONTHLY" ? "MONTHLY" : "YEARLY"
  );
  const [platformSettings, setPlatformSettings] =
    useState<PlatformPaymentSettings | null>(null);
  const [subPayMethod, setSubPayMethod] = useState<"GCASH" | "MAYA" | "BANK">(
    "GCASH"
  );
  const [subReferenceNo, setSubReferenceNo] = useState("");
  const [subProofUrl, setSubProofUrl] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [addGivingNow, setAddGivingNow] = useState(true);
  const [provider, setProvider] = useState<"GCASH" | "MAYA" | "QRPH" | "BANK">("GCASH");
  const [channelLabel, setChannelLabel] = useState("Official Church GCash");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        setUser(data.user || null);
        setCheckingAuth(false);
      })
      .catch(() => setCheckingAuth(false));

    fetch("/api/platform/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) {
          setPlatformSettings(data.settings);
          if (data.settings.gcashNumber) setSubPayMethod("GCASH");
          else if (data.settings.mayaNumber) setSubPayMethod("MAYA");
          else if (data.settings.bankAccountNumber) setSubPayMethod("BANK");
        }
      })
      .catch(() => {});
  }, []);

  const dynamicPlans = buildPlans(platformSettings || undefined);
  const discountPct = platformSettings?.yearlyDiscountPercent ?? 30;
  const selectedPricing = computePlanPrice(
    planTier,
    planTier === "BASIC" ? "MONTHLY" : billingCycle,
    platformSettings || undefined
  );

  function handleNameChange(val: string) {
    setName(val);
    if (!slugTouched) setSlug(slugify(val));
    if (!accountName && val.trim()) setAccountName(val.toUpperCase());
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name,
        slug: slug || slugify(name),
        tagline: tagline || undefined,
        city: city || undefined,
        address: address || undefined,
        serviceSchedule: serviceSchedule || undefined,
        logoUrl,
        primaryColor,
        accentColor,
        planTier,
        billingCycle: planTier === "BASIC" ? "MONTHLY" : billingCycle,
      };
      if (planTier !== "BASIC") {
        if (subReferenceNo.trim().length < 4) {
          setError(
            `Please enter your ${subPayMethod} payment reference number for the ${dynamicPlans[planTier].name} plan (or select Basic Free to launch with ₱0).`
          );
          setSubmitting(false);
          return;
        }
        payload.subscriptionPayment = {
          paymentMethod: subPayMethod,
          referenceNo: subReferenceNo.trim(),
          proofUrl: subProofUrl,
        };
      }
      if (addGivingNow && accountNumber.trim() && accountName.trim()) {
        payload.initialChannel = {
          provider,
          label: channelLabel || `${name} ${provider}`,
          accountName,
          accountNumber,
        };
      }

      const res = await fetch("/api/churches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create church.");
        setSubmitting(false);
        return;
      }
      router.push(`/c/${data.church.slug}`);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090b10] px-4 py-8 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-[#e5b454]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to ChurchOne Hub
        </Link>

        <div className="mb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e5b454]/30 bg-[#e5b454]/10 px-3 py-1 text-xs font-semibold text-[#e5b454]">
            <Sparkles className="h-3.5 w-3.5" />
            Self-Serve Church Workspace
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Create Your Own Church System
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Start Free on Basic, or launch directly on Advance / Pro (Save 30% with Yearly billing).
          </p>
        </div>

        {checkingAuth ? (
          <div className="rounded-3xl border border-white/10 bg-[#121620] p-10 text-center text-sm text-slate-400">
            Checking your session...
          </div>
        ) : !user ? (
          <div className="rounded-3xl border border-white/10 bg-[#121620] p-8 text-center">
            <ChurchEmblem color="#e5b454" size={56} className="mx-auto" />
            <h2 className="mt-3 text-lg font-bold text-white">
              Sign in first to own &amp; manage your church
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              Your account will become the Senior Pastor / Owner of the church workspace you create.
            </p>
            <div className="mt-5">
              <Link
                href={`/auth?next=/create-church?plan=${planTier}&cycle=${billingCycle}`}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e5b454] to-[#d49a35] px-5 py-3 text-sm font-bold text-[#090b10]"
              >
                Sign In or Create Account
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
                {error}
              </div>
            )}

            {/* Live Brand Preview */}
            <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#121620] p-5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Live Church App Preview
                </p>
                <span className="rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#e5b454]">
                  {planTier}
                  {planTier !== "BASIC" ? ` • ${billingCycle}` : " • FREE"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <ChurchEmblem color={primaryColor} logoUrl={logoUrl} size={52} />
                  <div>
                    <h2 className="text-lg font-extrabold text-white">
                      {name || "Your Church Name"}
                    </h2>
                    <p className="text-xs italic" style={{ color: primaryColor }}>
                      {tagline || "Together for a Greater Harvest"}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      /c/{slug || "your-church"}
                    </p>
                  </div>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-[#0b0e15] px-3 py-2 text-xs font-bold text-slate-200 hover:border-[#e5b454]">
                  <Upload className="h-3.5 w-3.5 text-[#e5b454]" />
                  <span>{logoUrl ? "Change Logo" : "Upload Logo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const compressed = await compressImageFile(file, {
                          maxWidth: 320,
                          maxHeight: 320,
                          quality: 0.84,
                        });
                        setLogoUrl(compressed);
                      } catch {}
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Section 1: Plan Selection */}
            <div className="rounded-3xl border border-[#e5b454]/30 bg-[#121620] p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-white">
                  <Crown className="h-4 w-4 text-[#e5b454]" />
                  1. Select Church Plan
                </h2>
                <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0b0e15] p-1">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("MONTHLY")}
                    className={`rounded-lg px-3 py-1 text-[11px] font-extrabold ${
                      billingCycle === "MONTHLY"
                        ? "bg-white text-[#090b10]"
                        : "text-slate-400"
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle("YEARLY")}
                    className={`rounded-lg px-3 py-1 text-[11px] font-extrabold ${
                      billingCycle === "YEARLY"
                        ? "bg-[#e5b454] text-[#090b10]"
                        : "text-slate-400"
                    }`}
                  >
                    Yearly (-{discountPct}%)
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {PLAN_ORDER.map((tierKey) => {
                  const p = dynamicPlans[tierKey];
                  const active = planTier === tierKey;
                  const monthlyVal =
                    billingCycle === "YEARLY"
                      ? p.yearlyMonthlyEquivalent
                      : p.monthlyPrice;
                  return (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() => setPlanTier(tierKey)}
                      className={`flex flex-col rounded-2xl border p-4 text-left transition ${
                        active
                          ? "border-[#e5b454] bg-[#1e1a12] ring-2 ring-[#e5b454]/30"
                          : "border-white/10 bg-[#0b0e15] hover:border-white/25"
                      }`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#e5b454]">
                        {p.badge}
                      </span>
                      <p className="mt-1 text-base font-extrabold text-white">{p.name}</p>
                      <p className="mt-2 text-xl font-extrabold text-white">
                        {tierKey === "BASIC" ? "₱0" : `₱${monthlyVal.toLocaleString()}`}
                        <span className="text-[11px] font-normal text-slate-400">
                          {tierKey === "BASIC" ? " free" : "/mo"}
                        </span>
                      </p>
                      {tierKey !== "BASIC" && billingCycle === "YEARLY" && (
                        <p className="mt-0.5 text-[10px] font-bold text-emerald-400">
                          ₱{p.yearlyTotal.toLocaleString()}/yr (Save {discountPct}%)
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* PAID PLAN CHECKOUT & SUPER ADMIN APPROVAL REQUIREMENT */}
              {planTier !== "BASIC" && (
                <div className="mt-4 rounded-2xl border border-[#e5b454]/40 bg-[#0b0e15] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#e5b454]">
                        <CreditCard className="h-4 w-4" />
                        Subscription Payment Required for {dynamicPlans[planTier].name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Send the exact amount to ChurchOne&apos;s official account below. Your workspace starts on Basic while the Platform Admin verifies your payment &amp; activates {dynamicPlans[planTier].name}!
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#e5b454]/15 px-3 py-1.5 text-right">
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        Total Due ({billingCycle})
                      </p>
                      <p className="font-mono text-base font-extrabold text-[#e5b454]">
                        ₱{selectedPricing.amount.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Active Platform Receiving Accounts */}
                  <div className="grid gap-2 sm:grid-cols-3 text-xs">
                    {platformSettings?.gcashNumber && (
                      <button
                        type="button"
                        onClick={() => setSubPayMethod("GCASH")}
                        className={`rounded-xl border p-3 text-left transition ${
                          subPayMethod === "GCASH"
                            ? "border-[#e5b454] bg-[#1e1a12]"
                            : "border-white/10 bg-[#141821]"
                        }`}
                      >
                        <p className="text-[10px] font-extrabold uppercase text-sky-400">
                          GCash
                        </p>
                        <p className="mt-0.5 font-bold text-white">
                          {platformSettings.gcashName || "ChurchOne"}
                        </p>
                        <p className="font-mono text-[#e5b454]">
                          {platformSettings.gcashNumber}
                        </p>
                      </button>
                    )}
                    {platformSettings?.mayaNumber && (
                      <button
                        type="button"
                        onClick={() => setSubPayMethod("MAYA")}
                        className={`rounded-xl border p-3 text-left transition ${
                          subPayMethod === "MAYA"
                            ? "border-[#e5b454] bg-[#1e1a12]"
                            : "border-white/10 bg-[#141821]"
                        }`}
                      >
                        <p className="text-[10px] font-extrabold uppercase text-emerald-400">
                          Maya
                        </p>
                        <p className="mt-0.5 font-bold text-white">
                          {platformSettings.mayaName}
                        </p>
                        <p className="font-mono text-[#e5b454]">
                          {platformSettings.mayaNumber}
                        </p>
                      </button>
                    )}
                    {platformSettings?.bankAccountNumber && (
                      <button
                        type="button"
                        onClick={() => setSubPayMethod("BANK")}
                        className={`rounded-xl border p-3 text-left transition ${
                          subPayMethod === "BANK"
                            ? "border-[#e5b454] bg-[#1e1a12]"
                            : "border-white/10 bg-[#141821]"
                        }`}
                      >
                        <p className="text-[10px] font-extrabold uppercase text-purple-400">
                          {platformSettings.bankName || "Bank Transfer"}
                        </p>
                        <p className="mt-0.5 font-bold text-white">
                          {platformSettings.bankAccountName}
                        </p>
                        <p className="font-mono text-[#e5b454]">
                          {platformSettings.bankAccountNumber}
                        </p>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-300">
                        {subPayMethod} Reference Number *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={subReferenceNo}
                        onChange={(e) => setSubReferenceNo(e.target.value)}
                        placeholder="e.g., 9012 3456 7890"
                        className="w-full rounded-xl border border-white/15 bg-[#141821] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-[#e5b454]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-300">
                        Receipt Screenshot (Recommended)
                      </label>
                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-[#141821] px-3 py-2.5 text-xs font-bold text-slate-300 hover:border-[#e5b454]">
                        {uploadingProof ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e5b454]" />
                        ) : (
                          <Upload className="h-3.5 w-3.5 text-[#e5b454]" />
                        )}
                        <span>
                          {subProofUrl
                            ? "Receipt Attached ✓"
                            : "Upload Payment Receipt"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingProof(true);
                            try {
                              const compressed = await compressImageFile(file, {
                                maxWidth: 900,
                                maxHeight: 1200,
                                quality: 0.78,
                              });
                              setSubProofUrl(compressed);
                            } finally {
                              setUploadingProof(false);
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Church Identity */}
            <div className="rounded-3xl border border-white/10 bg-[#121620] p-6">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-white">
                <Building2 className="h-4 w-4 text-[#e5b454]" />
                2. Church Identity &amp; Branding
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Church Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g., Victory Harvest Church Cebu"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Custom Church URL Slug *
                  </label>
                  <div className="flex items-center rounded-xl border border-white/10 bg-[#0b0e15] px-3 focus-within:border-[#e5b454]">
                    <span className="font-mono text-xs text-slate-500">/c/</span>
                    <input
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setSlug(slugify(e.target.value));
                      }}
                      placeholder="victory-cebu"
                      className="w-full bg-transparent py-2.5 pl-1 font-mono text-sm text-white outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    City / Municipality
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Tangub City"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Church Tagline / Vision
                  </label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Service Schedule
                  </label>
                  <input
                    type="text"
                    value={serviceSchedule}
                    onChange={(e) => setServiceSchedule(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Complete Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, Barangay, City"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
                  />
                </div>
              </div>

              <div className="mt-5 border-t border-white/10 pt-4">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Palette className="h-3.5 w-3.5 text-[#e5b454]" />
                  Church Accent Theme
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setPrimaryColor(preset.primary);
                        setAccentColor(preset.accent);
                      }}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        primaryColor === preset.primary
                          ? "border-[#e5b454] bg-[#e5b454]/15 text-white"
                          : "border-white/10 bg-[#0b0e15] text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: preset.primary }}
                      />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Section 3: Direct-to-Account Giving */}
            <div className="rounded-3xl border border-emerald-500/25 bg-[#121620] p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-white">
                    <HeartHandshake className="h-4 w-4 text-emerald-400" />
                    3. Direct-to-Account Giving Setup
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Donations go 100% directly to your church&apos;s own GCash, Maya, QR Ph, or Bank account.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-300">
                  <input
                    type="checkbox"
                    checked={addGivingNow}
                    onChange={(e) => setAddGivingNow(e.target.checked)}
                  />
                  Set up now
                </label>
              </div>

              {addGivingNow && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <select
                    value={provider}
                    onChange={(e) => {
                      const val = e.target.value as "GCASH" | "MAYA" | "QRPH" | "BANK";
                      setProvider(val);
                      setChannelLabel(`Official Church ${val}`);
                    }}
                    className="rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                  >
                    <option value="GCASH">GCash (Direct)</option>
                    <option value="MAYA">Maya (Direct)</option>
                    <option value="QRPH">QR Ph (Direct)</option>
                    <option value="BANK">Bank Account (Direct)</option>
                  </select>
                  <input
                    type="text"
                    value={channelLabel}
                    onChange={(e) => setChannelLabel(e.target.value)}
                    placeholder="Display Label"
                    className="rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                  />
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Account Name (Church Name)"
                    className="rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
                  />
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Account / Mobile Number"
                    className="rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 font-mono text-sm text-white outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3">
              <Link
                href="/"
                className="rounded-xl border border-white/10 bg-[#141821] px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/10"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] px-6 py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {planTier === "BASIC"
                  ? `Launch Free on ${dynamicPlans.BASIC.name} Plan`
                  : `Create Church & Submit ${dynamicPlans[planTier].name} Payment for Approval`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function CreateChurchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090b10] text-sm text-slate-400">
          Loading...
        </div>
      }
    >
      <CreateChurchFormInner />
    </Suspense>
  );
}

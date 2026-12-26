"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { ChurchEmblem } from "@/components/ChurchEmblem";

// Production-hardened: Demo login buttons are disabled in production
// (NEXT_PUBLIC_ALLOW_DEMO_LOGIN !== "true") and NEVER include Super Admin.
const ALLOW_DEMO_LOGIN = process.env.NEXT_PUBLIC_ALLOW_DEMO_LOGIN === "true";

const LOCAL_PREVIEW_ACCOUNTS = [
  {
    label: "Ptr. Cris Gonzales — New Born Church (PRO)",
    email: "pastor.cris@newbornchurch.org",
    password: "password123",
    badge: "DEMO PASTOR",
    redirect: "/c/new-born-church",
  },
  {
    label: "Ptr. Juan — Grace Fellowship Cebu (BASIC 6-MO FREE)",
    email: "pastor@gracecebu.org",
    password: "password123",
    badge: "DEMO BASIC",
    redirect: "/c/grace-cebu",
  },
];

function AuthFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const churchSlugParam = searchParams.get("church") || "";
  const refLeaderParam = searchParams.get("ref") || "";
  const initialModeParam = searchParams.get("mode") === "register" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register" | "forgot">(initialModeParam);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [ageGroup, setAgeGroup] = useState("ADULT");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot Password OTP flow
  const [otpStep, setOtpStep] = useState<"request" | "verify">("request");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : {
              fullName,
              email,
              phone: phone || undefined,
              password,
              ...(churchSlugParam ? { churchSlug: churchSlugParam } : {}),
              ...(refLeaderParam ? { invitedByMembershipId: refLeaderParam } : {}),
              ageGroup,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        setLoading(false);
        return;
      }

      // If Super Admin signs in from /auth without a specific redirect, go straight to /super-admin
      const target =
        searchParams.get("next") ||
        (churchSlugParam ? `/c/${churchSlugParam}` : null) ||
        (data.user?.isPlatformAdmin ? "/super-admin" : "/");
      router.push(target);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send OTP code.");
      } else {
        setNotice(
          data.message ||
            "6-digit OTP code sent! Please check your email inbox (and Spam folder)."
        );
        setOtpStep("verify");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetWithOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          code: otpCode.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password.");
      } else {
        setMode("login");
        setOtpStep("request");
        setOtpCode("");
        setNewPassword("");
        setConfirmNewPassword("");
        setPassword("");
        setNotice(
          data.message ||
            "Password reset successful! Sign in with your new password."
        );
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demo: (typeof LOCAL_PREVIEW_ACCOUNTS)[number]) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demo.email, password: demo.password }),
      });
      if (!res.ok) {
        setError("Demo login failed.");
        setLoading(false);
        return;
      }
      router.push(searchParams.get("next") || demo.redirect);
      router.refresh();
    } catch {
      setError("Demo login failed.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090b10] bg-[radial-gradient(ellipse_at_top,_rgba(229,180,84,0.18),_transparent_55%)] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-[#e5b454]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to ChurchOne Hub
        </Link>

        {/* Production Clean Login Card */}
        <div className="rounded-3xl border border-white/10 bg-[#121620]/95 p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <ChurchEmblem color="#e5b454" size={64} />
            <h1 className="mt-3 text-2xl font-extrabold tracking-wider text-white">
              CHURCH<span className="text-[#e5b454]">ONE</span>
            </h1>
            <p className="mt-1 text-xs italic text-[#e5b454]/90">
              Together for a Greater Harvest
            </p>
            <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
              Church Management System
            </p>
          </div>

          {churchSlugParam && (
            <div className="mb-4 rounded-2xl border border-[#e5b454]/35 bg-[#e5b454]/10 px-3.5 py-2.5 text-center text-xs text-[#f3ca74]">
              <strong className="block text-white">
                Joining Church: /c/{churchSlugParam}
              </strong>
              <span>
                Create your account below and you&apos;ll enter your church app automatically!
              </span>
            </div>
          )}

          {mode !== "forgot" && (
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#090b10] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-lg py-2 transition ${
                  mode === "login"
                    ? "bg-[#1c2230] text-[#e5b454]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-lg py-2 transition ${
                  mode === "register"
                    ? "bg-[#1c2230] text-[#e5b454]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {mode === "forgot" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-white">
                  <KeyRound className="h-4 w-4 text-[#e5b454]" />
                  Reset Password via Email OTP
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setOtpStep("request");
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-xs font-bold text-[#e5b454] hover:underline"
                >
                  Back to Sign In
                </button>
              </div>

              {otpStep === "request" ? (
                <form onSubmit={handleRequestOtp} className="space-y-3.5">
                  <p className="text-xs text-slate-400">
                    Enter your registered email address and we&apos;ll send a 6-digit OTP code valid for 10 minutes.
                  </p>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send 6-Digit OTP
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetWithOtp} className="space-y-3.5">
                  <p className="text-xs text-slate-400">
                    Enter the 6-digit OTP sent to <strong className="text-white">{email}</strong> and choose your new password.
                  </p>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="6-Digit OTP Code (e.g., 482910)"
                    className="w-full rounded-xl border border-[#e5b454]/40 bg-[#0b0e15] px-4 py-3 text-center font-mono text-lg font-extrabold tracking-[0.4em] text-[#e5b454] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New Password (min 8 characters)"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm New Password"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Verify OTP &amp; Reset Password
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setOtpStep("request")}
                    className="w-full text-center text-xs font-semibold text-slate-400 hover:text-[#e5b454]"
                  >
                    Didn&apos;t get the code? Request a new OTP
                  </button>
                </form>
              )}
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && (
              <>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name (e.g., Ptr. Cris Gonzales)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile Number (Optional)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                />
                {churchSlugParam && (
                  <select
                    value={ageGroup}
                    onChange={(e) => setAgeGroup(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e5b454]"
                  >
                    <option value="ADULT">Adult</option>
                    <option value="YOUNG_PRO">Young Professional</option>
                    <option value="YOUTH">Youth</option>
                    <option value="KIDS">Kids</option>
                  </select>
                )}
              </>
            )}

            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
              />
            </div>

            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Sign In" : "Create Account"}
            </button>

            {mode === "login" && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setOtpStep("request");
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-xs font-semibold text-[#e5b454] hover:underline"
                >
                  Forgot password? Reset with Email OTP
                </button>
              </div>
            )}
          </form>
          )}

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Protected by encrypted sessions &amp; brute-force rate limiting</span>
          </div>

          <p className="mt-4 text-center text-[11px] italic text-slate-500">
            Different People. One Mission. • Reach • Develop • Deploy
          </p>
        </div>

        {/* Local-only Demo Switcher (Hidden in Production!) */}
        {ALLOW_DEMO_LOGIN && (
          <div className="mt-5 rounded-3xl border border-white/10 bg-[#121620] p-5">
            <div className="mb-2.5 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#e5b454]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Local Development Demo Accounts
              </h2>
            </div>
            <div className="space-y-2">
              {LOCAL_PREVIEW_ACCOUNTS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(demo)}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-left transition hover:border-[#e5b454]/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{demo.label}</p>
                    <p className="truncate text-[11px] text-slate-400">{demo.email}</p>
                  </div>
                  <span className="ml-2 shrink-0 rounded-md bg-[#e5b454]/15 px-2 py-0.5 text-[10px] font-bold text-[#e5b454]">
                    {demo.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090b10] text-sm text-slate-400">
          Loading...
        </div>
      }
    >
      <AuthFormInner />
    </Suspense>
  );
}

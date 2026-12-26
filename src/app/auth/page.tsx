"use client";

import { Suspense, useEffect, useState } from "react";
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
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { ChurchEmblem } from "@/components/ChurchEmblem";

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

interface VerificationCapabilities {
  emailConfigured: boolean;
  emailProvider: string;
  smsConfigured: boolean;
  smsProvider: string;
}

function AuthFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const churchSlugParam = searchParams.get("church") || "";
  const refLeaderParam = searchParams.get("ref") || "";
  const modeParam = searchParams.get("mode");
  const recoverIdParam = searchParams.get("id") || "";
  const recoverCodeParam = searchParams.get("code") || "";
  const transferErrorParam = searchParams.get("error") || "";
  const initialModeParam: "login" | "register" | "forgot" =
    modeParam === "register"
      ? "register"
      : modeParam === "recover" || modeParam === "forgot"
        ? "forgot"
        : "login";

  const [mode, setMode] = useState<"login" | "register" | "forgot">(
    initialModeParam
  );

  // Capabilities detected from server (Gmail OTP & SMS OTP)
  const [caps, setCaps] = useState<VerificationCapabilities>({
    emailConfigured: true,
    emailProvider: "Gmail (Apps Script)",
    smsConfigured: false,
    smsProvider: "Not Configured",
  });

  // Login & Forgot Password shared identifier (Email OR Mobile Number)
  const [loginIdentifier, setLoginIdentifier] = useState(recoverIdParam);
  const [forgotIdentifier, setForgotIdentifier] = useState(recoverIdParam);

  // Sign Up state
  const [signupMethod, setSignupMethod] = useState<"EMAIL" | "PHONE">("EMAIL");
  const [signupStep, setSignupStep] = useState<"form" | "verify">("form");
  const [signupOtpChannel, setSignupOtpChannel] = useState<"EMAIL" | "PHONE">(
    "EMAIL"
  );
  const [signupOtpTarget, setSignupOtpTarget] = useState("");
  const [signupOtpCode, setSignupOtpCode] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [ageGroup, setAgeGroup] = useState("ADULT");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(
    transferErrorParam === "expired_transfer"
      ? "That device sign-in link has expired. Generate a fresh QR/link from your other phone."
      : transferErrorParam === "invalid_transfer" ||
          transferErrorParam === "transfer_failed"
        ? "That device sign-in link was already used or invalid. Generate a new one from your other phone."
        : null
  );
  const [notice, setNotice] = useState<string | null>(
    modeParam === "recover" && recoverIdParam && recoverCodeParam
      ? "Your Pastor Recovery Code is pre-filled! Just set your new password below."
      : null
  );
  const [loading, setLoading] = useState(false);

  // Forgot Password OTP flow
  const [otpStep, setOtpStep] = useState<"request" | "verify">(
    modeParam === "recover" && (recoverIdParam || recoverCodeParam)
      ? "verify"
      : "request"
  );
  const [otpCode, setOtpCode] = useState(
    recoverCodeParam.replace(/\D/g, "").slice(0, 6)
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    fetch("/api/auth/signup-otp")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.emailConfigured === "boolean") {
          setCaps(data);
        }
      })
      .catch(() => {});
  }, []);

  // Determine whether signup requires a 6-digit OTP verification step first
  // Strictly follows the user's chosen OTP channel (Email or Phone)
  const signupNeedsOtp =
    (signupMethod === "EMAIL" && caps.emailConfigured) ||
    (signupMethod === "PHONE" && caps.smsConfigured);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        setLoading(false);
        return;
      }

      const target =
        searchParams.get("next") ||
        (churchSlugParam ? `/c/${churchSlugParam}` : null) ||
        (data.user?.isPlatformAdmin
          ? "/super-admin"
          : data.defaultChurchSlug
            ? `/c/${data.defaultChurchSlug}`
            : "/");
      // Hard navigation ensures the fresh session cookie is sent immediately across all mobile browsers & PWAs
      window.location.assign(target);
      return;
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function completeRegistration(verifiedCode?: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          signupMethod,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          password,
          otpCode: verifiedCode?.trim() || undefined,
          ...(churchSlugParam ? { churchSlug: churchSlugParam } : {}),
          ...(refLeaderParam ? { invitedByMembershipId: refLeaderParam } : {}),
          ageGroup,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account.");
        setLoading(false);
        return;
      }

      if (data.pendingApproval) {
        setMode("login");
        setSignupStep("form");
        setSignupOtpCode("");
        setNotice(
          data.message ||
            "Account created! Waiting for Platform Admin approval before you can sign in."
        );
        setLoading(false);
        return;
      }

      const target =
        searchParams.get("next") ||
        (churchSlugParam ? `/c/${churchSlugParam}` : null) ||
        (data.user?.isPlatformAdmin
          ? "/super-admin"
          : data.defaultChurchSlug
            ? `/c/${data.defaultChurchSlug}`
            : "/");
      // Hard navigation ensures the fresh session cookie is sent immediately across all mobile browsers & PWAs
      window.location.assign(target);
      return;
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleRegisterStepOne(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    // If OTP is not required (e.g., Phone-only while SMS gateway isn't configured yet)
    if (!signupNeedsOtp) {
      await completeRegistration();
      return;
    }

    // Send 6-digit verification OTP strictly via the user's chosen channel
    const channel: "EMAIL" | "PHONE" = signupMethod;

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send verification code.");
      } else {
        setSignupOtpChannel(channel);
        setSignupOtpTarget(
          data.target || (channel === "EMAIL" ? email.trim() : phone.trim())
        );
        setSignupOtpCode("");
        setNotice(
          data.message ||
            `6-digit verification code sent to your ${
              channel === "EMAIL" ? "email" : "mobile number"
            }!`
        );
        setSignupStep("verify");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifySignupOtp(e: React.FormEvent) {
    e.preventDefault();
    if (signupOtpCode.trim().length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }
    await completeRegistration(signupOtpCode.trim());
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
        body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send OTP code.");
      } else {
        setNotice(
          data.message ||
            "6-digit OTP code sent! Please check your email or SMS."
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
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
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
          identifier: forgotIdentifier.trim(),
          code: otpCode.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password.");
      } else {
        setLoginIdentifier(forgotIdentifier.trim());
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
        body: JSON.stringify({ identifier: demo.email, password: demo.password }),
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

        {/* Auth Card */}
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
                Sign up with Email or Phone Number to enter your church app automatically!
              </span>
            </div>
          )}

          {mode !== "forgot" && (
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#090b10] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setSignupStep("form");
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
                  setSignupStep("form");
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

          {/* =============================================================== */}
          {/* FORGOT PASSWORD (EMAIL OR PHONE OTP)                            */}
          {/* =============================================================== */}
          {mode === "forgot" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-white">
                  <KeyRound className="h-4 w-4 text-[#e5b454]" />
                  Reset Password via OTP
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
                    Enter your registered <strong className="text-white">Email address</strong> or{" "}
                    <strong className="text-white">Mobile Number (09XX...)</strong> and we&apos;ll send a 6-digit OTP valid for 10 minutes.
                  </p>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      placeholder="Email or Mobile Number (09XX-XXX-XXXX)"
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

                  <div className="rounded-2xl border border-white/10 bg-[#0b0e15] p-3 text-center space-y-2">
                    <p className="text-[11px] text-slate-400">
                      Signed up with Phone Number &amp; no SMS yet? Ask your Pastor for a{" "}
                      <strong className="text-[#e5b454]">6-digit Recovery Code</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNotice(
                          "Enter your Mobile Number or Email, the 6-digit code from your Pastor, and your new password."
                        );
                        setOtpStep("verify");
                      }}
                      className="w-full rounded-xl border border-[#e5b454]/40 bg-[#e5b454]/10 py-2 text-xs font-extrabold text-[#e5b454] hover:bg-[#e5b454]/20"
                    >
                      I Have a 6-Digit Pastor Recovery Code →
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleResetWithOtp} className="space-y-3.5">
                  <p className="text-xs text-slate-400">
                    Enter your registered Email or Mobile Number, the 6-digit OTP / Pastor Recovery Code, and your new password.
                  </p>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      placeholder="Mobile Number (09XX...) or Email *"
                      className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="6-Digit OTP / Recovery Code (e.g., 482910)"
                    className="w-full rounded-xl border border-[#e5b454]/40 bg-[#0b0e15] px-4 py-3 text-center font-mono text-lg font-extrabold tracking-[0.4em] text-[#e5b454] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New Password (min 6 characters)"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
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
          )}

          {/* =============================================================== */}
          {/* SIGN IN (EMAIL OR PHONE NUMBER)                                 */}
          {/* =============================================================== */}
          {mode === "login" && (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="username"
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="Email or Mobile Number (09XX...)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                />
              </div>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="current-password"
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
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In
              </button>

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setForgotIdentifier(loginIdentifier);
                    setMode("forgot");
                    setOtpStep("request");
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-xs font-semibold text-[#e5b454] hover:underline"
                >
                  Forgot password? Reset with Email or Phone OTP
                </button>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* CREATE ACCOUNT (EMAIL OR PHONE + CHANNEL-BASED OTP VERIFY)      */}
          {/* =============================================================== */}
          {mode === "register" &&
            (signupStep === "verify" ? (
              <form onSubmit={handleVerifySignupOtp} className="space-y-4">
                <div className="rounded-2xl border border-[#e5b454]/30 bg-[#1a160f] p-3.5 text-center text-xs">
                  <p className="font-extrabold text-[#e5b454]">
                    {signupOtpChannel === "EMAIL"
                      ? "Email Verification Code"
                      : "Phone SMS Verification Code"}
                  </p>
                  <p className="mt-1 text-slate-300">
                    Enter the 6-digit code sent to{" "}
                    <strong className="text-white">{signupOtpTarget}</strong>
                  </p>
                </div>

                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={signupOtpCode}
                  onChange={(e) =>
                    setSignupOtpCode(
                      e.target.value.replace(/\D/g, "").slice(0, 6)
                    )
                  }
                  placeholder="Enter 6-Digit Code"
                  className="w-full rounded-xl border border-[#e5b454]/50 bg-[#0b0e15] px-4 py-3.5 text-center font-mono text-xl font-extrabold tracking-[0.45em] text-[#e5b454] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                />

                <button
                  type="submit"
                  disabled={loading || signupOtpCode.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-50"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Verify &amp; Create Account
                </button>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setSignupStep("form");
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-semibold text-slate-400 hover:text-white"
                  >
                    ← Edit details
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleRegisterStepOne}
                    className="font-bold text-[#e5b454] hover:underline"
                  >
                    Resend 6-digit code
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegisterStepOne} className="space-y-3.5">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name * (e.g., Juan Dela Cruz)"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                />

                {/* Always show BOTH Email and Mobile Number */}
                <div className="relative">
                  <Mail
                    className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                      signupMethod === "EMAIL" ? "text-[#e5b454]" : "text-slate-500"
                    }`}
                  />
                  <input
                    type="email"
                    required={signupMethod === "EMAIL"}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      signupMethod === "EMAIL"
                        ? "Email address * (for OTP verification)"
                        : "Email address (Optional)"
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                </div>

                <div className="relative">
                  <Phone
                    className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                      signupMethod === "PHONE" ? "text-[#e5b454]" : "text-slate-500"
                    }`}
                  />
                  <input
                    type="tel"
                    required={signupMethod === "PHONE"}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={
                      signupMethod === "PHONE"
                        ? "Mobile Number * (09XX-XXX-XXXX — for SMS OTP)"
                        : "Mobile Number (Optional — for OTP & verification)"
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                </div>

                {/* OTP Verification Channel Choice (Email OR Phone Number) */}
                <div className="rounded-2xl border border-white/10 bg-[#0b0e15] p-3 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Send 6-Digit Verification OTP To:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSignupMethod("EMAIL");
                        setError(null);
                        setNotice(null);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                        signupMethod === "EMAIL"
                          ? "border-[#e5b454] bg-[#e5b454]/15 text-[#e5b454]"
                          : "border-white/10 bg-[#141821] text-slate-400 hover:text-white"
                      }`}
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSignupMethod("PHONE");
                        setError(null);
                        setNotice(null);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                        signupMethod === "PHONE"
                          ? "border-[#e5b454] bg-[#e5b454]/15 text-[#e5b454]"
                          : "border-white/10 bg-[#141821] text-slate-400 hover:text-white"
                      }`}
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Phone SMS OTP
                    </button>
                  </div>

                  {signupMethod === "PHONE" && !caps.smsConfigured && (
                    <p className="text-[11px] leading-relaxed text-amber-200/90">
                      Android SMS Gateway is not connected yet — you can{" "}
                      <button
                        type="button"
                        onClick={() => setSignupMethod("EMAIL")}
                        className="font-bold text-[#e5b454] underline"
                      >
                        verify via Email OTP
                      </button>{" "}
                      now, or create your Phone account directly below.
                    </p>
                  )}
                </div>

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

                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create Password (min 6 characters)"
                    className="w-full rounded-xl border border-white/10 bg-[#0b0e15] py-3 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f0c76e] via-[#e5b454] to-[#cc922c] py-3 text-sm font-extrabold text-[#090b10] shadow-lg shadow-[#e5b454]/20 transition hover:brightness-110 disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {signupNeedsOtp
                    ? signupMethod === "PHONE"
                      ? "Send 6-Digit SMS OTP"
                      : "Send 6-Digit Email OTP"
                    : "Create Account with Phone"}
                </button>
              </form>
            ))}

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              Protected by OTP verification, encrypted sessions &amp; rate limiting
            </span>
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
                    <p className="truncate text-xs font-bold text-white">
                      {demo.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {demo.email}
                    </p>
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

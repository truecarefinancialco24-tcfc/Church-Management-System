"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Crown,
  HandHeart,
  Heart,
  HeartHandshake,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  Pin,
  PlayCircle,
  Plus,
  QrCode,
  Settings,
  Smartphone,
  Video,
} from "lucide-react";
import { formatDate, ROLE_LABELS } from "@/lib/format";
import { compressImageFile } from "@/lib/image-compress";
import { ChurchEmblem } from "../ChurchEmblem";
import { ChangePasswordCard } from "../ChangePasswordCard";
import { QrCodeCanvas } from "../QrCodeCanvas";
import {
  AnnouncementItem,
  AppScreen,
  ChurchInfo,
  DevotionalItem,
  Permissions,
  PlatformPaymentSettings,
  PrayerItem,
} from "./types";

interface MoreViewProps {
  screen: AppScreen;
  church: ChurchInfo;
  platformSettings?: PlatformPaymentSettings;
  user: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
    coverUrl?: string | null;
  } | null;
  membership: { id?: string; role: string; qrToken: string; familyName: string | null } | null;
  permissions: Permissions;
  hasLiveSermons?: boolean;
  announcements: AnnouncementItem[];
  prayers: PrayerItem[];
  devotionals: DevotionalItem[];
  onNavigate: (screen: AppScreen) => void;
  onUserMediaChange?: (media: {
    avatarUrl?: string | null;
    coverUrl?: string | null;
  }) => void;
  onAnnouncementsChange: (next: AnnouncementItem[]) => void;
  onPrayersChange: (next: PrayerItem[]) => void;
  onDevotionalsChange: (next: DevotionalItem[]) => void;
}

export function MoreView({
  screen,
  church,
  platformSettings,
  user,
  membership,
  permissions,
  hasLiveSermons = false,
  announcements,
  prayers,
  devotionals,
  onNavigate,
  onUserMediaChange,
  onAnnouncementsChange,
  onPrayersChange,
  onDevotionalsChange,
}: MoreViewProps) {
  const router = useRouter();
  const [inviteUrl, setInviteUrl] = useState(`https://churchone.app/c/${church.slug}`);
  const [copied, setCopied] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<"avatar" | "cover" | null>(
    null
  );
  const [generatingTransfer, setGeneratingTransfer] = useState(false);
  const [transferLink, setTransferLink] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [copiedTransfer, setCopiedTransfer] = useState(false);

  async function handleGenerateDeviceTransfer() {
    setGeneratingTransfer(true);
    setCopiedTransfer(false);
    setTransferError(null);
    try {
      const res = await fetch("/api/auth/device-transfer", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.transferUrl) {
        setTransferLink(data.transferUrl);
      } else {
        setTransferError(
          data.error ||
            "Could not generate QR link. Please refresh the page and try again."
        );
      }
    } catch {
      setTransferError("Network error. Please check your internet and try again.");
    } finally {
      setGeneratingTransfer(false);
    }
  }

  async function handleOwnMediaUpload(
    kind: "avatar" | "cover",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingMedia(kind);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: kind === "cover" ? 1100 : 320,
        maxHeight: kind === "cover" ? 460 : 320,
        quality: kind === "cover" ? 0.78 : 0.82,
      });
      const payload =
        kind === "cover" ? { coverUrl: compressed } : { avatarUrl: compressed };
      const res = await fetch("/api/auth/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        onUserMediaChange?.(payload);
      }
    } finally {
      setUploadingMedia(null);
    }
  }

  // Announcement form
  const [showPostAnn, setShowPostAnn] = useState(false);
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [annPinned, setAnnPinned] = useState(false);
  const [postingAnn, setPostingAnn] = useState(false);

  // Prayer form
  const [showPostPrayer, setShowPostPrayer] = useState(false);
  const [prTitle, setPrTitle] = useState("");
  const [prContent, setPrContent] = useState("");
  const [prVisibility, setPrVisibility] = useState<"PUBLIC" | "PASTORS_ONLY">("PUBLIC");
  const [prAnon, setPrAnon] = useState(false);
  const [postingPr, setPostingPr] = useState(false);

  // Devotional form
  const [showPostDev, setShowPostDev] = useState(false);
  const [devTitle, setDevTitle] = useState("");
  const [devScripture, setDevScripture] = useState("");
  const [devContent, setDevContent] = useState("");
  const [postingDev, setPostingDev] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setInviteUrl(`${window.location.origin}/c/${church.slug}`);
    }
  }, [church.slug]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth");
    router.refresh();
  }

  async function handlePostAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setPostingAnn(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/announcements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: annTitle,
          content: annContent,
          category: "GENERAL",
          isPinned: annPinned,
        }),
      });
      const data = await res.json();
      if (res.ok && data.announcement) {
        onAnnouncementsChange([
          {
            id: data.announcement.id,
            title: data.announcement.title,
            content: data.announcement.content,
            category: data.announcement.category,
            isPinned: data.announcement.isPinned,
            authorName: data.announcement.author.fullName,
            createdAt: data.announcement.createdAt,
          },
          ...announcements,
        ]);
        setAnnTitle("");
        setAnnContent("");
        setAnnPinned(false);
        setShowPostAnn(false);
      }
    } finally {
      setPostingAnn(false);
    }
  }

  async function handlePostPrayer(e: React.FormEvent) {
    e.preventDefault();
    setPostingPr(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/prayers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: prTitle || undefined,
          content: prContent,
          visibility: prVisibility,
          isAnonymous: prAnon,
        }),
      });
      const data = await res.json();
      if (res.ok && data.prayer) {
        onPrayersChange([
          {
            id: data.prayer.id,
            title: data.prayer.title,
            content: data.prayer.content,
            visibility: data.prayer.visibility,
            isAnonymous: data.prayer.isAnonymous,
            prayedCount: 0,
            createdAt: data.prayer.createdAt,
            authorName: prAnon ? "You (Anonymous)" : user?.fullName || "You",
            hasPrayed: false,
          },
          ...prayers,
        ]);
        setPrTitle("");
        setPrContent("");
        setShowPostPrayer(false);
      }
    } finally {
      setPostingPr(false);
    }
  }

  async function handleTogglePray(id: string) {
    if (!user) return;
    const res = await fetch(`/api/churches/${church.slug}/prayers/${id}/pray`, {
      method: "POST",
    });
    if (res.ok) {
      const data = await res.json();
      onPrayersChange(
        prayers.map((p) =>
          p.id === id
            ? { ...p, hasPrayed: data.hasPrayed, prayedCount: data.prayedCount }
            : p
        )
      );
    }
  }

  async function handlePostDevotional(e: React.FormEvent) {
    e.preventDefault();
    setPostingDev(true);
    try {
      const res = await fetch(`/api/churches/${church.slug}/devotionals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: devTitle,
          scripture: devScripture,
          content: devContent,
        }),
      });
      const data = await res.json();
      if (res.ok && data.devotional) {
        onDevotionalsChange([
          {
            id: data.devotional.id,
            title: data.devotional.title,
            scripture: data.devotional.scripture,
            content: data.devotional.content,
            publishedDate: data.devotional.publishedDate,
            authorName: data.devotional.author.fullName,
          },
          ...devotionals,
        ]);
        setDevTitle("");
        setDevScripture("");
        setDevContent("");
        setShowPostDev(false);
      }
    } finally {
      setPostingDev(false);
    }
  }

  // =========================================================================
  // SUB-SCREEN: ANNOUNCEMENTS
  // =========================================================================
  if (screen === "announcements") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => onNavigate("more")}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Announcements
          </button>
          {permissions.canPostAnnouncement && (
            <button
              onClick={() => setShowPostAnn(!showPostAnn)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Plus className="h-3.5 w-3.5" /> Post
            </button>
          )}
        </div>

        {showPostAnn && (
          <form
            onSubmit={handlePostAnnouncement}
            className="rounded-2xl border border-white/10 bg-[#141821] p-4 space-y-3"
          >
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <textarea
              required
              rows={3}
              value={annContent}
              onChange={(e) => setAnnContent(e.target.value)}
              placeholder="Share church news and reminders..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#e5b454]"
            />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={annPinned}
                  onChange={(e) => setAnnPinned(e.target.checked)}
                />
                Pin to top
              </label>
              <button
                type="submit"
                disabled={postingAnn}
                className="rounded-xl bg-[#e5b454] px-4 py-2 text-xs font-extrabold text-[#090b10]"
              >
                {postingAnn ? "Publishing..." : "Publish"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {announcements.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-white/10 bg-[#141821] p-4"
            >
              <div className="mb-1.5 flex items-center gap-2 text-[11px]">
                {a.isPinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#e5b454]/15 px-2 py-0.5 font-bold text-[#e5b454]">
                    <Pin className="h-3 w-3" /> Pinned
                  </span>
                )}
                <span className="text-slate-400">
                  {formatDate(a.createdAt)} • {a.authorName}
                </span>
              </div>
              <h3 className="text-sm font-bold text-white">{a.title}</h3>
              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                {a.content}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUB-SCREEN: PRAYER WALL
  // =========================================================================
  if (screen === "prayers") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => onNavigate("more")}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Prayer Requests
          </button>
          {membership && (
            <button
              onClick={() => setShowPostPrayer(!showPostPrayer)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Plus className="h-3.5 w-3.5" /> Pray
            </button>
          )}
        </div>

        {showPostPrayer && (
          <form
            onSubmit={handlePostPrayer}
            className="rounded-2xl border border-white/10 bg-[#141821] p-4 space-y-3"
          >
            <input
              type="text"
              value={prTitle}
              onChange={(e) => setPrTitle(e.target.value)}
              placeholder="Prayer title (optional)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
            />
            <textarea
              required
              rows={3}
              value={prContent}
              onChange={(e) => setPrContent(e.target.value)}
              placeholder="How can our church family pray for you?"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  value={prVisibility}
                  onChange={(e) =>
                    setPrVisibility(e.target.value as "PUBLIC" | "PASTORS_ONLY")
                  }
                  className="rounded-lg border border-white/10 bg-[#0b0e15] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="PUBLIC">Public Wall</option>
                  <option value="PASTORS_ONLY">Pastors Only (Private)</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={prAnon}
                    onChange={(e) => setPrAnon(e.target.checked)}
                  />
                  Anonymous
                </label>
              </div>
              <button
                type="submit"
                disabled={postingPr}
                className="rounded-xl bg-[#e5b454] px-4 py-2 text-xs font-extrabold text-[#090b10]"
              >
                {postingPr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Submit"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {prayers.map((p) => (
            <div
              key={p.id}
              className={`rounded-2xl border p-4 ${
                p.visibility === "PASTORS_ONLY"
                  ? "border-amber-500/30 bg-amber-500/10"
                  : "border-white/10 bg-[#141821]"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-white">{p.authorName}</span>
                <span className="text-[11px] text-slate-400">
                  {formatDate(p.createdAt)}
                </span>
                {p.visibility === "PASTORS_ONLY" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-[#e5b454]">
                    <Lock className="h-3 w-3" /> Pastors Only
                  </span>
                )}
              </div>
              {p.title && (
                <p className="mt-1 text-sm font-bold text-[#e5b454]">{p.title}</p>
              )}
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {p.content}
              </p>
              <button
                onClick={() => handleTogglePray(p.id)}
                className={`mt-3 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  p.hasPrayed
                    ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                    : "bg-white/10 text-slate-200 hover:bg-white/15"
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${p.hasPrayed ? "fill-rose-400 text-rose-400" : ""}`}
                />
                {p.hasPrayed ? "Prayed" : "I Prayed"} ({p.prayedCount})
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUB-SCREEN: BIBLE READING / DEVOTIONALS
  // =========================================================================
  if (screen === "devotionals") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => onNavigate("more")}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Bible Reading &amp; Devotionals
          </button>
          {permissions.canPostAnnouncement && (
            <button
              onClick={() => setShowPostDev(!showPostDev)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#e5b454] px-3 py-1.5 text-xs font-extrabold text-[#090b10]"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          )}
        </div>

        {showPostDev && (
          <form
            onSubmit={handlePostDevotional}
            className="rounded-2xl border border-white/10 bg-[#141821] p-4 space-y-3"
          >
            <input
              type="text"
              required
              value={devTitle}
              onChange={(e) => setDevTitle(e.target.value)}
              placeholder="Devotional Title"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
            />
            <input
              type="text"
              required
              value={devScripture}
              onChange={(e) => setDevScripture(e.target.value)}
              placeholder="Scripture Reference (e.g., Matthew 9:37-38)"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-[#e5b454] outline-none"
            />
            <textarea
              required
              rows={4}
              value={devContent}
              onChange={(e) => setDevContent(e.target.value)}
              placeholder="Write today's devotional reflection..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-sm text-white outline-none"
            />
            <button
              type="submit"
              disabled={postingDev}
              className="w-full rounded-xl bg-[#e5b454] py-2.5 text-xs font-extrabold text-[#090b10]"
            >
              {postingDev ? "Publishing..." : "Publish Devotional"}
            </button>
          </form>
        )}

        <div className="space-y-3">
          {devotionals.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/15 bg-[#141821] p-8 text-center text-xs text-slate-400">
              No daily devotionals published yet.
            </p>
          ) : (
            devotionals.map((dev) => (
              <div
                key={dev.id}
                className="rounded-3xl border border-white/10 bg-[#141821] p-5"
              >
                <span className="rounded-full bg-[#e5b454]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#e5b454]">
                  {dev.scripture}
                </span>
                <h3 className="mt-2 text-base font-bold text-white">{dev.title}</h3>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                  {dev.content}
                </p>
                <p className="mt-3 text-[11px] text-slate-500">
                  {dev.publishedDate} • By {dev.authorName}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUB-SCREEN: SINGLE OFFICIAL CHURCH INVITE QR CODE
  // =========================================================================
  if (screen === "qrid") {
    return (
      <div className="space-y-4">
        <button
          onClick={() => onNavigate("more")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Church Invite QR Code
        </button>

        <div className="rounded-3xl border border-[#e5b454]/35 bg-gradient-to-b from-[#1a160f] to-[#141821] p-6 text-center space-y-4">
          <div className="flex flex-col items-center">
            <ChurchEmblem
              color={church.primaryColor}
              logoUrl={church.logoUrl}
              alt={church.name}
              size={48}
            />
            <p className="mt-2 text-xs font-extrabold uppercase tracking-[0.2em] text-[#e5b454]">
              Official Church Invite QR Code
            </p>
            <h3 className="mt-1 text-xl font-extrabold text-white">
              {church.name}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-300">
              Share this <strong>ONE QR code</strong> to invite all members &amp; guests. When they scan it on their phone, they can <strong>Install {church.name} App directly on their Home Screen</strong>, create their account, and await Pastor approval!
            </p>
          </div>

          <QrCodeCanvas
            value={inviteUrl}
            size={210}
            label={inviteUrl}
            downloadFileName={`${church.slug}-church-invite-qr`}
          />

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              onClick={() => {
                navigator.clipboard.writeText(inviteUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-5 py-2.5 text-xs font-extrabold text-[#090b10]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Invite Link Copied!" : "Copy Church Invite Link"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUB-SCREEN: ACCOUNT SECURITY (CHANGE PASSWORD)
  // =========================================================================
  if (screen === "security") {
    return (
      <div className="space-y-4">
        <button
          onClick={() => onNavigate("more")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" /> Account Security
        </button>

        {user ? (
          <div className="space-y-4">
            {/* 1-Tap Sign In on Another Phone (QR Code + Instant Link) */}
            <div className="rounded-3xl border border-sky-400/35 bg-gradient-to-b from-[#101c2a] to-[#141821] p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Open My Account on Another Phone
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Generate a 1-time 10-minute QR code or link here, then scan or open it on your new phone to sign in automatically!
                  </p>
                </div>
              </div>

              {transferError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {transferError}
                </div>
              )}

              {!transferLink ? (
                <button
                  type="button"
                  disabled={generatingTransfer}
                  onClick={handleGenerateDeviceTransfer}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-[#090b10] hover:bg-sky-400 disabled:opacity-50"
                >
                  {generatingTransfer ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <QrCode className="h-4 w-4" />
                  )}
                  Generate 1-Tap Phone Sign-In QR &amp; Link
                </button>
              ) : (
                <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0b0e15] p-4 text-center">
                  <p className="text-[11px] font-bold text-sky-300">
                    Scan with your new phone camera (valid 10 mins, 1-time use):
                  </p>
                  <QrCodeCanvas
                    value={transferLink}
                    size={180}
                    label="Scan on new phone to sign in"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard
                          .writeText(transferLink)
                          .catch(() => {});
                        setCopiedTransfer(true);
                        setTimeout(() => setCopiedTransfer(false), 2500);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#e5b454] py-2 text-xs font-extrabold text-[#090b10]"
                    >
                      {copiedTransfer ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedTransfer ? "Link Copied!" : "Copy 1-Tap Sign-In Link"}
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateDeviceTransfer}
                      className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-white/5"
                    >
                      New
                    </button>
                  </div>
                </div>
              )}
            </div>

            <ChangePasswordCard />
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#141821] p-6 text-center text-xs text-slate-400">
            Please sign in to manage your account password.
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 10: MORE / MENU (Mockup Screen 10)
  // =========================================================================
  const menuItems = [
    ...(membership
      ? [
          {
            label: "Church Messages & Group Chats",
            sub: "Personal 1-on-1 DMs & create Ministry / Life Group chats",
            icon: MessageCircle,
            onClick: () => onNavigate("messages"),
          },
          {
            label: "Online Video Calls & Meetings",
            sub: "Life Group Online, Leaders Meetings & Weak 4G Turbo Calls",
            icon: Video,
            onClick: () => onNavigate("video"),
          },
        ]
      : []),
    {
      label: "Events & Church Goals",
      sub: "Upcoming services, RSVP banners & church ministry goals",
      icon: Calendar,
      onClick: () => onNavigate("events"),
    },
    {
      label: "Attendance Tracking",
      sub: "Sunday, Youth, Kids & Life Groups",
      icon: ClipboardCheck,
      onClick: () => onNavigate("attendance"),
    },
    {
      label: "Volunteer & Sunday Roster",
      sub: "Preacher, Worship Leader, Musicians, Ushers & Media",
      icon: CalendarDays,
      onClick: () => onNavigate("roster"),
    },
    ...(permissions.canAccessAdmin
      ? [
          {
            label: "Baptism & Dedication Certificates",
            sub: "Printable Water Baptism, Dedication & Commissioning PDFs",
            icon: Award,
            onClick: () => onNavigate("certificates"),
          },
        ]
      : []),
    {
      label: permissions.canManageFinance
        ? "Finances & Direct Giving"
        : "Direct Giving",
      sub: permissions.canManageFinance
        ? "Tithes, Offerings, Expenses & Church Accounts"
        : "Give directly to your church's official accounts",
      icon: HeartHandshake,
      onClick: () => onNavigate("finances"),
    },
    {
      label: "Reports & Analytics",
      sub: "Attendance Trends, Member Status & Discipleship",
      icon: BarChart3,
      onClick: () => onNavigate("reports"),
    },
    {
      label: "Announcements",
      sub: `${announcements.length} church updates`,
      icon: Bell,
      onClick: () => onNavigate("announcements"),
    },
    {
      label: "Bible Reading & Devotionals",
      sub: "Daily Word & church devotionals",
      icon: BookOpen,
      onClick: () => onNavigate("devotionals"),
    },
    {
      label: "Prayer Requests",
      sub: "Public Prayer Wall & Pastors-only prayers",
      icon: HandHeart,
      onClick: () => onNavigate("prayers"),
    },
    {
      label: "Church Invite QR Code",
      sub: "1 official QR code to invite members to join & sign up",
      icon: QrCode,
      onClick: () => onNavigate("qrid"),
    },
    ...(hasLiveSermons || church.customModules.sermonsHub
      ? [
          {
            label: "Live Services & Recordings",
            sub: "Watch Sunday livestreams, YouTube/FB Live & sermon notes",
            icon: PlayCircle,
            onClick: () => onNavigate("sermons"),
          },
        ]
      : []),
    ...(church.customModules.pastoralBooking
      ? [
          {
            label: "Pastoral Care & Service Booking (Add-On)",
            sub: "Book Counseling, Baptism, House Blessing & Dedication",
            icon: CalendarCheck,
            onClick: () => onNavigate("bookings"),
          },
        ]
      : []),
    ...(permissions.canAccessAdmin
      ? [
          {
            label: "Request Custom Feature / Add-On",
            sub: "Suggest upgrades or custom modules just for your church",
            icon: MessageSquarePlus,
            onClick: () => onNavigate("requests"),
          },
        ]
      : []),
    ...(user
      ? [
          {
            label: "Open on Another Phone / Security",
            sub: "1-tap QR sign-in for new phone & change password",
            icon: Smartphone,
            onClick: () => onNavigate("security"),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold text-white">More</h2>

      {/* Facebook-Style User Profile & Cover Photo Card */}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821]">
        {/* Cover Photo */}
        <div className="relative h-28 w-full bg-gradient-to-r from-[#2c2111] via-[#1c1710] to-[#111520]">
          {user?.coverUrl && (
            <img
              src={user.coverUrl}
              alt="Cover photo"
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#141821]/80 via-transparent to-transparent" />
          {user && (
            <label className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-black/60 px-2.5 py-1.5 text-[10px] font-bold text-white backdrop-blur-md hover:border-[#e5b454]">
              {uploadingMedia === "cover" ? (
                <Loader2 className="h-3 w-3 animate-spin text-[#e5b454]" />
              ) : (
                <Camera className="h-3 w-3 text-[#e5b454]" />
              )}
              Edit Cover
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleOwnMediaUpload("cover", e)}
                className="hidden"
              />
            </label>
          )}
        </div>

        {/* Overlapping Profile Avatar + Name */}
        <div className="relative flex items-end justify-between gap-3 px-4 pb-4 pt-2">
          <div className="flex items-end gap-3 min-w-0">
            <div className="relative -mt-10 shrink-0">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="h-16 w-16 rounded-full border-4 border-[#141821] object-cover shadow-lg"
                />
              ) : (
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#141821] text-lg font-extrabold text-[#090b10] shadow-lg"
                  style={{ backgroundColor: church.primaryColor }}
                >
                  {(user?.fullName || "GU").slice(0, 2).toUpperCase()}
                </div>
              )}
              {user && (
                <label
                  className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border-2 border-[#141821] bg-[#e5b454] text-[#090b10] shadow"
                  title="Change Profile Photo"
                >
                  {uploadingMedia === "avatar" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Camera className="h-3 w-3" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleOwnMediaUpload("avatar", e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            <div className="min-w-0 pb-0.5">
              <p className="truncate text-sm font-extrabold text-white">
                {user?.fullName || "Guest Visitor"}
              </p>
              <p className="text-xs font-semibold text-[#e5b454]">
                {membership ? ROLE_LABELS[membership.role] || membership.role : "Not joined yet"}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate("billing")}
            className="shrink-0 rounded-full bg-[#e5b454]/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#e5b454] ring-1 ring-[#e5b454]/30 hover:bg-[#e5b454]/25"
          >
            {church.planTier === "PRO"
              ? "PRO"
              : church.planTier === "ADVANCE"
                ? "ADVANCE"
                : "BASIC • FREE"}
          </button>
        </div>
      </div>

      {/* Upgrade Plan Highlight Card */}
      <button
        onClick={() => onNavigate("billing")}
        className="flex w-full items-center justify-between rounded-2xl border border-[#e5b454]/40 bg-gradient-to-r from-[#261d0f] to-[#141821] p-4 text-left transition hover:border-[#e5b454]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e5b454] text-[#090b10]">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-white">
              Plan &amp; Upgrade ({church.planTier})
            </p>
            <p className="text-[11px] text-[#e5b454]">
              {platformSettings?.basicFreeMonths ?? 6} Months Free Basic • Advance ₱
              {(platformSettings?.advanceMonthlyPrice ?? 199).toLocaleString()}/mo • Pro ₱
              {(platformSettings?.proMonthlyPrice ?? 499).toLocaleString()}/mo (-
              {platformSettings?.yearlyDiscountPercent ?? 30}% Yearly)
            </p>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-[#e5b454]" />
      </button>

      {/* Menu List (Mockup Screen 10) */}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821] divide-y divide-white/5">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={item.onClick}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-white/5"
            >
              <div className="flex items-center gap-3.5">
                <Icon className="h-5 w-5 text-[#e5b454]" />
                <div>
                  <p className="text-sm font-bold text-white">{item.label}</p>
                  <p className="text-[11px] text-slate-400">{item.sub}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-500" />
            </button>
          );
        })}

        {membership && (
          <Link
            href={`/c/${church.slug}/admin`}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-white/5"
          >
            <div className="flex items-center gap-3.5">
              <Settings className="h-5 w-5 text-[#e5b454]" />
              <div>
                <p className="text-sm font-bold text-white">
                  {permissions.isOwner
                    ? "Church Settings & Branding"
                    : "Church Info & Branding"}
                </p>
                <p className="text-[11px] text-slate-400">
                  {permissions.isOwner
                    ? "Edit branding, vision, direct accounts & roles (Senior Pastor)"
                    : "View church profile, vision, schedule & contact info (View Only)"}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </Link>
        )}

        <Link
          href="/"
          className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-white/5"
        >
          <div className="flex items-center gap-3.5">
            <Building2 className="h-5 w-5 text-slate-400" />
            <div>
              <p className="text-sm font-bold text-slate-200">
                Switch Church / Platform Hub
              </p>
              <p className="text-[11px] text-slate-400">
                Browse other churches or create a new church
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-500" />
        </Link>

        {user && (
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left text-rose-400 transition hover:bg-rose-500/10"
          >
            <LogOut className="h-5 w-5" />
            <span className="text-sm font-bold">Logout</span>
          </button>
        )}
      </div>

      {/* Footer Church Branding (Mockup Screen 10 bottom) */}
      <div className="flex items-center justify-center gap-3 pt-3 text-center">
        <ChurchEmblem
          color={church.primaryColor}
          logoUrl={church.logoUrl}
          alt={church.name}
          size={36}
        />
        <div className="text-left">
          <p className="text-xs font-extrabold uppercase tracking-wider text-white">
            {church.name}
          </p>
          <p className="text-[10px] text-slate-400">Church Management System</p>
        </div>
      </div>
    </div>
  );
}

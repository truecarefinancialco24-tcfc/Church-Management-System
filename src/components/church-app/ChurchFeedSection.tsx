"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  Pin,
  Radio,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { moderatePostText } from "@/lib/content-moderation";
import { scanImageForSafety } from "@/lib/image-safety";
import { compressImageFile } from "@/lib/image-compress";
import { AppScreen, ChurchPostItem, ChurchSermonItem } from "./types";

interface ChurchFeedSectionProps {
  churchSlug: string;
  churchName: string;
  primaryColor: string;
  currentUserId: string | null;
  currentUserName: string;
  currentUserAvatar: string | null;
  isMember: boolean;
  canModerate: boolean;
  canGoLive: boolean;
  hasLiveSermons: boolean;
  liveSermon: ChurchSermonItem | null;
  posts: ChurchPostItem[];
  onPostsChange: (next: ChurchPostItem[]) => void;
  onLiveSermonCreated: (sermon: ChurchSermonItem) => void;
  onNavigate: (screen: AppScreen) => void;
}

const POST_TYPES = [
  { id: "GENERAL", label: "Update" },
  { id: "TESTIMONY", label: "Testimony" },
  { id: "PRAYER", label: "Prayer" },
  { id: "VERSE", label: "Bible Verse" },
] as const;

function getEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return id ? `https://www.youtube.com/embed/${id}?autoplay=0&rel=0` : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v");
        return id ? `https://www.youtube.com/embed/${id}?autoplay=0&rel=0` : null;
      }
      if (
        parsed.pathname.startsWith("/live/") ||
        parsed.pathname.startsWith("/embed/")
      ) {
        const id = parsed.pathname.split("/")[2];
        return id ? `https://www.youtube.com/embed/${id}?autoplay=0&rel=0` : null;
      }
    }
    if (
      host === "facebook.com" ||
      host === "m.facebook.com" ||
      host === "fb.watch"
    ) {
      return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
        url
      )}&show_text=false`;
    }
  } catch {
    return null;
  }
  return null;
}

export function ChurchFeedSection({
  churchSlug,
  churchName,
  primaryColor,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  isMember,
  canModerate,
  canGoLive,
  hasLiveSermons,
  liveSermon,
  posts,
  onPostsChange,
  onLiveSermonCreated,
  onNavigate,
}: ChurchFeedSectionProps) {
  // Post composer state
  const [content, setContent] = useState("");
  const [postType, setPostType] = useState<
    "GENERAL" | "TESTIMONY" | "PRAYER" | "VERSE"
  >("GENERAL");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoFlagged, setPhotoFlagged] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [posting, setPosting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);

  // Comments state
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentError, setCommentError] = useState<Record<string, string>>({});
  const [sendingCommentId, setSendingCommentId] = useState<string | null>(null);

  // Moderation busy state
  const [busyPostId, setBusyPostId] = useState<string | null>(null);

  // Quick "Go Live" modal for Pastors / Leaders right from the Home Page
  const [showGoLiveModal, setShowGoLiveModal] = useState(false);
  const [liveTitle, setLiveTitle] = useState("Sunday Worship Service — LIVE");
  const [liveSpeaker, setLiveSpeaker] = useState(currentUserName);
  const [liveUrl, setLiveUrl] = useState("");
  const [liveNotes, setLiveNotes] = useState("");
  const [startingLive, setStartingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const pendingReviewPosts = posts.filter((p) => p.status === "PENDING_REVIEW");
  const publishedPosts = posts.filter((p) => p.status === "PUBLISHED");
  const myPendingPosts = !canModerate
    ? pendingReviewPosts.filter((p) => p.authorId === currentUserId)
    : [];

  const liveEmbedUrl = liveSermon ? getEmbedUrl(liveSermon.videoUrl) : null;

  async function handleSelectPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposerError(null);
    setComposerNotice(null);
    setScanningPhoto(true);
    try {
      // 1. Run automated client-side NSFW / Skin-exposure & filename safety check
      const safety = await scanImageForSafety(file);
      if (!safety.safe) {
        setPhotoUrl(null);
        setPhotoFlagged(false);
        setComposerError(
          safety.reason ||
            "This photo was blocked by our Church Safety Filter."
        );
        e.target.value = "";
        return;
      }

      // 2. Compress cleanly for fast mobile loading
      const compressed = await compressImageFile(file, {
        maxWidth: 960,
        maxHeight: 960,
        quality: 0.78,
      });
      setPhotoUrl(compressed);
      setPhotoFlagged(safety.flagged);
    } catch {
      setComposerError("Could not process photo. Please choose a JPG or PNG image.");
    } finally {
      setScanningPhoto(false);
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    setComposerError(null);
    setComposerNotice(null);

    const trimmed = content.trim();
    if (!trimmed) {
      setComposerError("Please write a message to post.");
      return;
    }

    // Immediate client-side moderation feedback (also enforced strictly server-side!)
    const mod = moderatePostText(trimmed);
    if (!mod.allowed) {
      setComposerError(
        mod.reason ||
          "Your post contains restricted words and cannot be published on this church wall."
      );
      return;
    }

    setPosting(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: trimmed,
          postType,
          imageUrl: photoUrl,
          imageFlagged: photoFlagged,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposerError(data.error || "Could not publish post.");
      } else if (data.post) {
        onPostsChange([data.post, ...posts]);
        setContent("");
        setPhotoUrl(null);
        setPhotoFlagged(false);
        setPostType("GENERAL");
        if (data.pendingReview) {
          setComposerNotice(
            "Your photo post was submitted for Pastor Safety Review and will appear on the public wall once approved!"
          );
        } else {
          setComposerNotice("Posted to your church wall!");
          setTimeout(() => setComposerNotice(null), 3000);
        }
      }
    } finally {
      setPosting(false);
    }
  }

  async function handleToggleLike(postId: string) {
    if (!isMember) return;
    const res = await fetch(
      `/api/churches/${churchSlug}/posts/${postId}/like`,
      { method: "POST" }
    );
    if (res.ok) {
      const data = await res.json();
      onPostsChange(
        posts.map((p) =>
          p.id === postId
            ? { ...p, hasLiked: data.hasLiked, likeCount: data.likeCount }
            : p
        )
      );
    }
  }

  async function handleSendComment(postId: string, e: React.FormEvent) {
    e.preventDefault();
    const draft = (commentDrafts[postId] || "").trim();
    if (!draft) return;

    const mod = moderatePostText(draft);
    if (!mod.allowed) {
      setCommentError((prev) => ({
        ...prev,
        [postId]:
          mod.reason || "Restricted language is not allowed in comments.",
      }));
      return;
    }

    setSendingCommentId(postId);
    setCommentError((prev) => ({ ...prev, [postId]: "" }));
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/posts/${postId}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: draft }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setCommentError((prev) => ({
          ...prev,
          [postId]: data.error || "Could not add comment.",
        }));
      } else if (data.comment) {
        onPostsChange(
          posts.map((p) =>
            p.id === postId
              ? { ...p, comments: [...p.comments, data.comment] }
              : p
          )
        );
        setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      }
    } finally {
      setSendingCommentId(null);
    }
  }

  async function handleModeratePost(
    postId: string,
    action: "APPROVE" | "REJECT" | "TOGGLE_PIN"
  ) {
    setBusyPostId(postId);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/posts`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, action }),
      });
      const data = await res.json();
      if (res.ok) {
        if (action === "REJECT") {
          onPostsChange(posts.filter((p) => p.id !== postId));
        } else if (action === "APPROVE") {
          onPostsChange(
            posts.map((p) =>
              p.id === postId
                ? { ...p, status: "PUBLISHED", flagReason: null }
                : p
            )
          );
        } else if (action === "TOGGLE_PIN") {
          onPostsChange(
            posts
              .map((p) =>
                p.id === postId ? { ...p, isPinned: Boolean(data.isPinned) } : p
              )
              .sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
          );
        }
      }
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleDeletePost(postId: string) {
    setBusyPostId(postId);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/posts?postId=${encodeURIComponent(postId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onPostsChange(posts.filter((p) => p.id !== postId));
      }
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleStartLiveStream(e: React.FormEvent) {
    e.preventDefault();
    setStartingLive(true);
    setLiveError(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/sermons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: liveTitle.trim(),
          speaker: liveSpeaker.trim() || currentUserName,
          videoUrl: liveUrl.trim(),
          notes: liveNotes.trim() || undefined,
          isLive: true,
          preachedAt: new Date().toISOString().slice(0, 10),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLiveError(data.error || "Could not start live broadcast.");
      } else if (data.sermon) {
        onLiveSermonCreated({
          id: data.sermon.id,
          title: data.sermon.title,
          speaker: data.sermon.speaker,
          series: data.sermon.series || null,
          videoUrl: data.sermon.videoUrl || null,
          notes: data.sermon.notes || null,
          isLive: true,
          preachedAt: data.sermon.preachedAt,
          createdAt: data.sermon.createdAt,
        });
        setShowGoLiveModal(false);
        setLiveUrl("");
        setLiveNotes("");
      }
    } finally {
      setStartingLive(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* ================================================================= */}
      {/* EMBEDDED LIVE SERVICE VIDEO RIGHT ON THE CHURCH PAGE              */}
      {/* ================================================================= */}
      {hasLiveSermons && liveSermon && (
        <div className="overflow-hidden rounded-3xl border-2 border-rose-500/60 bg-[#141821] shadow-xl shadow-rose-500/10">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-rose-600/35 via-rose-500/20 to-[#141821] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
                <span className="h-2 w-2 rounded-full bg-white animate-ping" />
                LIVE NOW
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-white">
                  {liveSermon.title}
                </p>
                <p className="truncate text-[11px] text-rose-200/90">
                  {churchName} • Speaker: {liveSermon.speaker}
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate("sermons")}
              className="shrink-0 rounded-xl border border-rose-400/40 bg-black/30 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
            >
              All Replays →
            </button>
          </div>

          {liveEmbedUrl ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                src={liveEmbedUrl}
                title={liveSermon.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          ) : liveSermon.videoUrl ? (
            <div className="p-4 text-center">
              <a
                href={liveSermon.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-rose-400"
              >
                <ExternalLink className="h-4 w-4" />
                Watch Live Stream Now
              </a>
            </div>
          ) : null}

          {liveSermon.notes && (
            <p className="border-t border-white/10 px-4 py-2.5 text-xs text-slate-300">
              {liveSermon.notes}
            </p>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* FACEBOOK-STYLE POST COMPOSER (WITH BAD-WORD & NSFW PHOTO FILTER)  */}
      {/* ================================================================= */}
      {isMember && (
        <form
          onSubmit={handlePublishPost}
          className="rounded-3xl border border-white/10 bg-[#141821] p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            {currentUserAvatar ? (
              <img
                src={currentUserAvatar}
                alt={currentUserName}
                className="h-10 w-10 shrink-0 rounded-full border border-[#e5b454]/40 object-cover"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-[#090b10]"
                style={{ backgroundColor: primaryColor }}
              >
                {currentUserName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <textarea
              rows={2}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (composerError) setComposerError(null);
              }}
              placeholder={`Share a testimony, Bible verse, or blessing with ${churchName}...`}
              className="w-full resize-none rounded-2xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
            />
          </div>

          {/* Post Type Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {POST_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPostType(t.id)}
                className={`rounded-full px-3 py-1 text-[10px] font-bold transition ${
                  postType === t.id
                    ? "bg-[#e5b454] text-[#090b10]"
                    : "border border-white/10 bg-[#0b0e15] text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Photo Preview */}
          {photoUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black">
              <img
                src={photoUrl}
                alt="Post attachment"
                className="max-h-64 w-full object-contain"
              />
              <button
                type="button"
                onClick={() => {
                  setPhotoUrl(null);
                  setPhotoFlagged(false);
                }}
                className="absolute right-2 top-2 rounded-full bg-black/75 p-1.5 text-white hover:bg-rose-500"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              {!canModerate && (
                <p className="bg-amber-500/20 px-3 py-1.5 text-[10px] font-semibold text-amber-200">
                  Photo Safety Active: Member photos are checked by your Pastor before appearing publicly.
                </p>
              )}
            </div>
          )}

          {composerError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{composerError}</span>
            </div>
          )}

          {composerNotice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{composerNotice}</span>
            </div>
          )}

          {/* Action Bar: Photo | Go Live | Safety Badge | Post */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]/50">
                {scanningPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e5b454]" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
                )}
                {scanningPhoto ? "Scanning..." : "Photo"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSelectPhoto}
                  className="hidden"
                />
              </label>

              {canGoLive && hasLiveSermons && (
                <button
                  type="button"
                  onClick={() => setShowGoLiveModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-extrabold text-rose-300 hover:bg-rose-500/25"
                >
                  <Radio className="h-3.5 w-3.5" />
                  Go Live
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span
                className="hidden items-center gap-1 text-[10px] text-slate-500 sm:inline-flex"
                title="Automatic profanity, explicit text & photo safety moderation is active"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                Safe Wall
              </span>
              <button
                type="submit"
                disabled={posting || scanningPhoto || !content.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-4 py-1.5 text-xs font-extrabold text-[#090b10] disabled:opacity-50"
              >
                {posting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Post
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ================================================================= */}
      {/* PASTOR MODERATION QUEUE (PENDING MEMBER PHOTOS)                   */}
      {/* ================================================================= */}
      {canModerate && pendingReviewPosts.length > 0 && (
        <div className="rounded-3xl border border-amber-400/40 bg-[#1c160b] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#e5b454]">
              <AlertTriangle className="h-4 w-4" />
              Photo Safety Review ({pendingReviewPosts.length} pending)
            </h3>
            <span className="text-[10px] text-amber-200/80">
              Hidden from members until you approve
            </span>
          </div>

          <div className="space-y-3">
            {pendingReviewPosts.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-white/10 bg-[#0b0e15] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white">
                    {p.authorName}{" "}
                    <span className="font-normal text-slate-400">
                      • {formatDateTime(p.createdAt)}
                    </span>
                  </p>
                  {p.flagReason && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold text-amber-300">
                      Needs Review
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-line text-xs text-slate-200">
                  {p.content}
                </p>
                {p.imageUrl && (
                  <img
                    src={p.imageUrl}
                    alt="Pending review"
                    className="max-h-56 w-full rounded-xl border border-white/10 bg-black object-contain"
                  />
                )}
                <div className="flex items-center gap-2">
                  <button
                    disabled={busyPostId === p.id}
                    onClick={() => handleModeratePost(p.id, "APPROVE")}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-[#090b10] hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Publish
                  </button>
                  <button
                    disabled={busyPostId === p.id}
                    onClick={() => handleModeratePost(p.id, "REJECT")}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Member's own pending photo notice */}
      {myPendingPosts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          You have <strong>{myPendingPosts.length}</strong> photo post waiting for Pastor safety review.
        </div>
      )}

      {/* ================================================================= */}
      {/* CHURCH COMMUNITY WALL (PUBLISHED FACEBOOK-STYLE POSTS)            */}
      {/* ================================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white">
            Church Community Wall
          </h3>
          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected &amp; Moderated
          </span>
        </div>

        {publishedPosts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-6 text-center text-xs text-slate-400">
            No posts on the church wall yet. Be the first to share a praise report, Bible verse, or encouragement above!
          </div>
        ) : (
          publishedPosts.map((post) => {
            const isOwnerOrMod = canModerate || post.authorId === currentUserId;
            const commentsOpen = openCommentsId === post.id;

            return (
              <article
                key={post.id}
                className="overflow-hidden rounded-3xl border border-white/10 bg-[#141821]"
              >
                {/* Post Header */}
                <div className="flex items-start justify-between gap-2 p-4 pb-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {post.authorAvatarUrl ? (
                      <img
                        src={post.authorAvatarUrl}
                        alt={post.authorName}
                        className="h-10 w-10 shrink-0 rounded-full border border-white/15 object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-[#090b10]"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {post.authorName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-extrabold text-white">
                          {post.authorName}
                        </p>
                        {post.authorTitle && (
                          <span className="rounded-full bg-[#e5b454]/15 px-2 py-0.5 text-[9px] font-extrabold text-[#e5b454]">
                            {post.authorTitle}
                          </span>
                        )}
                        {post.isPinned && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/20 px-2 py-0.5 text-[9px] font-bold text-sky-300">
                            <Pin className="h-2.5 w-2.5" /> Pinned
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {formatDateTime(post.createdAt)}
                        {post.postType !== "GENERAL" ? ` • ${post.postType}` : ""}
                      </p>
                    </div>
                  </div>

                  {isOwnerOrMod && (
                    <div className="flex shrink-0 items-center gap-1">
                      {canModerate && (
                        <button
                          onClick={() => handleModeratePost(post.id, "TOGGLE_PIN")}
                          disabled={busyPostId === post.id}
                          className={`rounded-lg p-1.5 text-slate-400 hover:bg-white/10 ${
                            post.isPinned ? "text-[#e5b454]" : ""
                          }`}
                          title={post.isPinned ? "Unpin post" : "Pin to top"}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDeletePost(post.id)}
                        disabled={busyPostId === post.id}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                        title="Delete post"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Post Content */}
                <div className="px-4 pb-3">
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
                    {post.content}
                  </p>
                </div>

                {/* Post Photo */}
                {post.imageUrl && (
                  <div className="border-y border-white/5 bg-black">
                    <img
                      src={post.imageUrl}
                      alt="Church wall post"
                      className="max-h-96 w-full object-contain"
                    />
                  </div>
                )}

                {/* Reaction Bar: Amen / Like & Comment */}
                <div className="grid grid-cols-2 border-t border-white/10 px-2 py-1.5 text-xs font-bold">
                  <button
                    onClick={() => handleToggleLike(post.id)}
                    disabled={!isMember}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition ${
                      post.hasLiked
                        ? "text-rose-400"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        post.hasLiked ? "fill-rose-400 text-rose-400" : ""
                      }`}
                    />
                    Amen {post.likeCount > 0 ? `(${post.likeCount})` : ""}
                  </button>

                  <button
                    onClick={() =>
                      setOpenCommentsId(commentsOpen ? null : post.id)
                    }
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-slate-300 transition hover:bg-white/5 hover:text-white"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Comment {post.comments.length > 0 ? `(${post.comments.length})` : ""}
                  </button>
                </div>

                {/* Comments Drawer */}
                {commentsOpen && (
                  <div className="border-t border-white/10 bg-[#0d1119] p-3.5 space-y-3">
                    {post.comments.length === 0 ? (
                      <p className="text-center text-[11px] text-slate-500">
                        No comments yet. Write an encouraging reply!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-start gap-2.5 rounded-2xl bg-[#141821] px-3 py-2"
                          >
                            {c.authorAvatarUrl ? (
                              <img
                                src={c.authorAvatarUrl}
                                alt={c.authorName}
                                className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-extrabold text-[#e5b454]">
                                {c.authorName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold text-white">
                                {c.authorName}{" "}
                                <span className="font-normal text-[10px] text-slate-500">
                                  • {formatDateTime(c.createdAt)}
                                </span>
                              </p>
                              <p className="mt-0.5 text-xs text-slate-200">
                                {c.content}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {commentError[post.id] && (
                      <p className="text-[11px] font-semibold text-rose-300">
                        {commentError[post.id]}
                      </p>
                    )}

                    {isMember && (
                      <form
                        onSubmit={(e) => handleSendComment(post.id, e)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={commentDrafts[post.id] || ""}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                          placeholder="Write an encouraging comment..."
                          className="flex-1 rounded-xl border border-white/10 bg-[#141821] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
                        />
                        <button
                          type="submit"
                          disabled={
                            sendingCommentId === post.id ||
                            !(commentDrafts[post.id] || "").trim()
                          }
                          className="rounded-xl bg-[#e5b454] p-2 text-[#090b10] disabled:opacity-50"
                        >
                          {sendingCommentId === post.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* ================================================================= */}
      {/* QUICK "GO LIVE" MODAL RIGHT FROM THE CHURCH HOME PAGE             */}
      {/* ================================================================= */}
      {showGoLiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleStartLiveStream}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-rose-500/40 bg-[#121620] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Radio className="h-4 w-4 text-rose-400" />
                Go Live on Church Page
              </h3>
              <button
                type="button"
                onClick={() => setShowGoLiveModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Paste your YouTube Live or Facebook Live link below — it will appear immediately as a playable{" "}
              <strong className="text-rose-300">LIVE NOW</strong> player on your Church Home Page!
            </p>

            {liveError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                {liveError}
              </div>
            )}

            <input
              type="text"
              required
              value={liveTitle}
              onChange={(e) => setLiveTitle(e.target.value)}
              placeholder="Live Service Title *"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-rose-400"
            />
            <input
              type="text"
              required
              value={liveSpeaker}
              onChange={(e) => setLiveSpeaker(e.target.value)}
              placeholder="Preacher / Speaker *"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-rose-400"
            />
            <input
              type="url"
              required
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              placeholder="YouTube Live or Facebook Live URL *"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-rose-400"
            />
            <textarea
              rows={2}
              value={liveNotes}
              onChange={(e) => setLiveNotes(e.target.value)}
              placeholder="Optional sermon notes or welcome message..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-rose-400"
            />

            <button
              type="submit"
              disabled={startingLive}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {startingLive ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Radio className="h-4 w-4" />
              )}
              Start Live on Church Page
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

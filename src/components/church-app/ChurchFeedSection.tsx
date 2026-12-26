"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  MessageCircle,
  Pin,
  Radio,
  RefreshCw,
  Reply,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import {
  checkImageFileNameSafety,
  moderatePostText,
} from "@/lib/content-moderation";
import { scanImageForSafety } from "@/lib/image-safety";
import { compressImageFile } from "@/lib/image-compress";
import {
  REACTION_META,
  REACTION_TYPES,
  type ReactionType,
} from "@/lib/post-utils";
import { PhotoLightbox } from "./PhotoLightbox";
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
  onViewMemberProfile?: (userId: string) => void;
}

const POST_TYPES = [
  { id: "GENERAL", label: "Update" },
  { id: "TESTIMONY", label: "Testimony" },
  { id: "PRAYER", label: "Prayer" },
  { id: "VERSE", label: "Bible Verse" },
] as const;

const MAX_PHOTOS_PER_POST = 4;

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
  onViewMemberProfile,
}: ChurchFeedSectionProps) {
  // Post composer state (supports multiple photos!)
  const [content, setContent] = useState("");
  const [postType, setPostType] = useState<
    "GENERAL" | "TESTIMONY" | "PRAYER" | "VERSE"
  >("GENERAL");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoFlagged, setPhotoFlagged] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [showVideoPanel, setShowVideoPanel] = useState(false);
  const [videoUrlDraft, setVideoUrlDraft] = useState("");
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);

  // Live feed sync state
  const [refreshingFeed, setRefreshingFeed] = useState(false);

  // Reactions picker & Share toast state
  const [reactionPickerPostId, setReactionPickerPostId] = useState<
    string | null
  >(null);
  const [commentReactionPickerId, setCommentReactionPickerId] = useState<
    string | null
  >(null);
  const [replyingToByPost, setReplyingToByPost] = useState<
    Record<string, { commentId: string; authorName: string } | null>
  >({});
  const [shareToastPostId, setShareToastPostId] = useState<string | null>(null);

  // Full-screen photo lightbox state
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
    caption?: string;
  } | null>(null);

  // Comments state
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {}
  );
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

  const fetchLatestPosts = useCallback(
    async (silent = true) => {
      if (!silent) setRefreshingFeed(true);
      try {
        const res = await fetch(`/api/churches/${churchSlug}/posts`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.posts)) {
            onPostsChange(data.posts);
          }
        }
      } catch {
        // ignore transient offline poll
      } finally {
        if (!silent) setRefreshingFeed(false);
      }
    },
    [churchSlug, onPostsChange]
  );

  // Live auto-refresh every 10 seconds + on window focus so posts from other phones appear immediately!
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLatestPosts(true);
      }
    }, 10000);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        fetchLatestPosts(true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchLatestPosts]);

  const pendingReviewPosts = posts.filter((p) => p.status === "PENDING_REVIEW");
  const publishedPosts = posts.filter((p) => p.status === "PUBLISHED");
  const myPendingPosts = !canModerate
    ? pendingReviewPosts.filter((p) => p.authorId === currentUserId)
    : [];

  const liveEmbedUrl = liveSermon ? getEmbedUrl(liveSermon.videoUrl) : null;

  async function handleSelectPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = MAX_PHOTOS_PER_POST - photoUrls.length;
    if (remainingSlots <= 0) {
      setComposerError(
        `Maximum of ${MAX_PHOTOS_PER_POST} photos per post reached.`
      );
      e.target.value = "";
      return;
    }

    const batch = files.slice(0, remainingSlots);
    setComposerError(null);
    setComposerNotice(null);
    setScanningPhoto(true);

    try {
      const safeCompressed: string[] = [];
      let anyBorderline = photoFlagged;
      let blockedCount = 0;
      let blockedReason = "";

      for (const file of batch) {
        // 1. Automatic Anti-Nude / Immodest Image Safety Scanner on EVERY photo
        const safety = await scanImageForSafety(file);
        if (!safety.safe) {
          blockedCount++;
          blockedReason =
            safety.reason ||
            "Nude or immodest photo automatically blocked by Church Safety Filter.";
          continue;
        }
        if (safety.flagged) {
          anyBorderline = true;
        }

        // 2. Compress cleanly so up to 4 photos stay fast and light on mobile data
        const compressed = await compressImageFile(file, {
          maxWidth: 800,
          maxHeight: 800,
          quality: 0.72,
        });
        safeCompressed.push(compressed);
      }

      if (blockedCount > 0) {
        setComposerError(
          `${blockedCount} photo${
            blockedCount === 1 ? " was" : "s were"
          } automatically restricted by our Anti-Nude Church Safety Filter. Please upload wholesome church photos only.`
        );
        // Log automatic safety restriction on server
        fetch(`/api/churches/${churchSlug}/posts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blockedMediaReason: blockedReason,
          }),
        }).catch(() => {});
      }

      if (safeCompressed.length > 0) {
        setPhotoUrls((prev) =>
          [...prev, ...safeCompressed].slice(0, MAX_PHOTOS_PER_POST)
        );
        setPhotoFlagged(anyBorderline);
      }
    } catch {
      setComposerError(
        "Could not process one or more photos. Please choose JPG or PNG images."
      );
    } finally {
      setScanningPhoto(false);
      e.target.value = "";
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    setComposerError(null);
    setComposerNotice(null);

    const trimmed = content.trim();
    const cleanVideo = videoUrlDraft.trim() || null;
    if (!trimmed && photoUrls.length === 0 && !cleanVideo) {
      setComposerError(
        "Please write a message or attach a photo or video."
      );
      return;
    }

    // Immediate client-side moderation feedback (also enforced strictly server-side!)
    if (trimmed) {
      const mod = moderatePostText(trimmed);
      if (!mod.allowed) {
        setComposerError(
          mod.reason ||
            "Your post contains restricted words and cannot be published on this church wall."
        );
        return;
      }
    }

    setPosting(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: trimmed,
          postType,
          imageUrls: photoUrls,
          videoUrl: cleanVideo,
          imageFlagged: photoFlagged,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposerError(data.error || "Could not publish post.");
      } else if (data.post) {
        onPostsChange([data.post, ...posts]);
        setContent("");
        setPhotoUrls([]);
        setPhotoFlagged(false);
        setVideoUrlDraft("");
        setVideoFileName(null);
        setShowVideoPanel(false);
        setPostType("GENERAL");
        if (data.pendingReview) {
          setComposerNotice(
            "A borderline photo was flagged for Pastor Safety Review and will appear once approved."
          );
        } else {
          setComposerNotice("Posted live to your church wall!");
          setTimeout(() => setComposerNotice(null), 3000);
        }
      }
    } finally {
      setPosting(false);
    }
  }

  async function handleReact(postId: string, reaction: ReactionType) {
    if (!isMember) return;
    setReactionPickerPostId(null);

    const res = await fetch(
      `/api/churches/${churchSlug}/posts/${postId}/like`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reaction }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      onPostsChange(
        posts.map((p) =>
          p.id === postId
            ? {
                ...p,
                hasLiked: data.hasLiked,
                myReaction: data.myReaction,
                likeCount: data.likeCount,
                reactions: data.reactions,
              }
            : p
        )
      );
    }
  }

  async function handleSharePost(post: ChurchPostItem) {
    const shareUrl = `${window.location.origin}/c/${churchSlug}#post-${post.id}`;
    const snippet = post.content
      ? `${post.authorName} on ${churchName}:\n"${post.content.slice(0, 180)}${
          post.content.length > 180 ? "..." : ""
        }"`
      : `${post.authorName} shared photos on ${churchName}`;

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `${churchName} — ChurchOne`,
          text: snippet,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User cancelled native share or unsupported; fall through to copy
    }

    try {
      await navigator.clipboard.writeText(`${snippet}\n${shareUrl}`);
      setShareToastPostId(post.id);
      setTimeout(() => setShareToastPostId(null), 2500);
    } catch {
      // ignore clipboard errors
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
    const replyTarget = replyingToByPost[postId] || null;
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/posts/${postId}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: draft,
            parentCommentId: replyTarget?.commentId || null,
          }),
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
        setReplyingToByPost((prev) => ({ ...prev, [postId]: null }));
      }
    } finally {
      setSendingCommentId(null);
    }
  }

  async function handleReactComment(
    postId: string,
    commentId: string,
    reaction: ReactionType
  ) {
    if (!isMember) return;
    setCommentReactionPickerId(null);
    const res = await fetch(
      `/api/churches/${churchSlug}/posts/${postId}/comments`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentId, reaction }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      onPostsChange(
        posts.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: p.comments.map((c) =>
                  c.id === commentId
                    ? { ...c, reactions: data.reactions || {} }
                    : c
                ),
              }
            : p
        )
      );
    }
  }

  function handleSelectVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposerError(null);
    const nameSafe = checkImageFileNameSafety(file.name);
    if (!nameSafe.allowed) {
      setComposerError(
        "This video file was blocked by the Church Safety Filter."
      );
      e.target.value = "";
      return;
    }
    if (file.size > 550 * 1024) {
      setComposerError(
        "Direct video clips must be under 550 KB. For longer HD videos, paste a YouTube or Facebook video link below!"
      );
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setVideoUrlDraft(reader.result);
        setVideoFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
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
      {/* FACEBOOK-STYLE POST COMPOSER (MULTI-PHOTO + ANTI-NUDE SHIELD)     */}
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
              placeholder={`Share a testimony, Bible verse, or photos with ${churchName}...`}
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

          {/* Multi-Photo Preview Grid */}
          {photoUrls.length > 0 && (
            <div className="space-y-2">
              <div
                className={`grid gap-1.5 ${
                  photoUrls.length === 1 ? "grid-cols-1" : "grid-cols-2"
                }`}
              >
                {photoUrls.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative overflow-hidden rounded-2xl border border-white/15 bg-black"
                  >
                    <img
                      src={src}
                      alt={`Attachment ${idx + 1}`}
                      className={`w-full object-cover ${
                        photoUrls.length === 1 ? "max-h-64 object-contain" : "h-36"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = photoUrls.filter((_, i) => i !== idx);
                        setPhotoUrls(next);
                        if (next.length === 0) setPhotoFlagged(false);
                      }}
                      className="absolute right-2 top-2 rounded-full bg-black/80 p-1.5 text-white hover:bg-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <p className="flex items-center justify-between text-[10px] text-emerald-300">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {photoUrls.length}/{MAX_PHOTOS_PER_POST} photo
                  {photoUrls.length === 1 ? "" : "s"} passed Anti-Nude Safety Scan
                </span>
                {photoFlagged && (
                  <span className="text-amber-300">
                    Borderline photo will be reviewed by Pastor
                  </span>
                )}
              </p>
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

          {/* Optional Video Attachment Panel (Upload Short Clip OR Paste YouTube/FB/MP4 Link) */}
          {showVideoPanel && (
            <div className="rounded-2xl border border-sky-400/30 bg-[#0b0e15] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-sky-300">
                  <Video className="h-3.5 w-3.5" />
                  Attach Video to Post
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowVideoPanel(false);
                    setVideoUrlDraft("");
                    setVideoFileName(null);
                  }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="url"
                value={
                  videoUrlDraft.startsWith("data:video/") ? "" : videoUrlDraft
                }
                onChange={(e) => {
                  setVideoUrlDraft(e.target.value);
                  setVideoFileName(null);
                }}
                placeholder="Paste YouTube, Facebook Video, or MP4 link (any length HD)..."
                className="w-full rounded-xl border border-white/10 bg-[#141821] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#141821] px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-sky-400">
                  <Video className="h-3.5 w-3.5 text-sky-400" />
                  {videoFileName
                    ? `Clip: ${videoFileName}`
                    : "Or Upload Short Clip (≤550KB)"}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={handleSelectVideoFile}
                    className="hidden"
                  />
                </label>
                {videoUrlDraft && (
                  <span className="text-[10px] font-bold text-emerald-400">
                    ✓ Video ready to post
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Action Bar: Multi-Photos | Video | Go Live | Safety Badge | Post */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#e5b454]/50 ${
                  photoUrls.length >= MAX_PHOTOS_PER_POST ? "opacity-50" : ""
                }`}
              >
                {scanningPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e5b454]" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
                )}
                {scanningPhoto
                  ? "Scanning..."
                  : photoUrls.length > 0
                    ? `Photos (${photoUrls.length}/${MAX_PHOTOS_PER_POST})`
                    : "Photos"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={photoUrls.length >= MAX_PHOTOS_PER_POST || scanningPhoto}
                  onChange={handleSelectPhotos}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowVideoPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition ${
                  showVideoPanel || videoUrlDraft
                    ? "border-sky-400 bg-sky-500/20 text-sky-300"
                    : "border-white/10 bg-[#0b0e15] text-slate-200 hover:border-sky-400/50"
                }`}
              >
                <Video className="h-3.5 w-3.5 text-sky-400" />
                Video
              </button>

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
                title="Automatic profanity & anti-nude photo protection is active"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                Anti-Nude Shield
              </span>
              <button
                type="submit"
                disabled={
                  posting ||
                  scanningPhoto ||
                  (!content.trim() &&
                    photoUrls.length === 0 &&
                    !videoUrlDraft.trim())
                }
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
      {/* PASTOR MODERATION QUEUE (BORDERLINE FLAGGED PHOTOS)               */}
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
            {pendingReviewPosts.map((p) => {
              const pImgs =
                p.imageUrls && p.imageUrls.length > 0
                  ? p.imageUrls
                  : p.imageUrl
                    ? [p.imageUrl]
                    : [];
              return (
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
                  {p.content && (
                    <p className="whitespace-pre-line text-xs text-slate-200">
                      {p.content}
                    </p>
                  )}
                  {pImgs.length > 0 && (
                    <div
                      className={`grid gap-1.5 ${
                        pImgs.length === 1 ? "grid-cols-1" : "grid-cols-2"
                      }`}
                    >
                      {pImgs.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt="Pending review"
                          onClick={() =>
                            setLightbox({
                              images: pImgs,
                              index: i,
                              caption: `${p.authorName}'s photo`,
                            })
                          }
                          className="max-h-56 w-full cursor-pointer rounded-xl border border-white/10 bg-black object-contain"
                        />
                      ))}
                    </div>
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
              );
            })}
          </div>
        </div>
      )}

      {/* Member's own pending photo notice */}
      {myPendingPosts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          You have <strong>{myPendingPosts.length}</strong> photo post waiting
          for Pastor safety review.
        </div>
      )}

      {/* ================================================================= */}
      {/* CHURCH COMMUNITY WALL (PUBLISHED FACEBOOK-STYLE POSTS)            */}
      {/* ================================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-white">
            Church Community Wall
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchLatestPosts(false)}
              disabled={refreshingFeed}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#141821] px-2.5 py-1 text-[10px] font-bold text-slate-300 hover:border-[#e5b454]/50 hover:text-[#e5b454]"
              title="Refresh church feed"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshingFeed ? "animate-spin text-[#e5b454]" : ""}`}
              />
              Refresh
            </button>
            <span className="hidden items-center gap-1 text-[10px] font-semibold text-emerald-400 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              Live &amp; Protected
            </span>
          </div>
        </div>

        {publishedPosts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-6 text-center text-xs text-slate-400">
            No posts on the church wall yet. Be the first to share a praise
            report, Bible verse, or church photos above!
          </div>
        ) : (
          publishedPosts.map((post) => {
            const isOwnerOrMod = canModerate || post.authorId === currentUserId;
            const commentsOpen = openCommentsId === post.id;
            const pickerOpen = reactionPickerPostId === post.id;
            const postImages =
              post.imageUrls && post.imageUrls.length > 0
                ? post.imageUrls
                : post.imageUrl
                  ? [post.imageUrl]
                  : [];

            // Active reaction emojis sorted by count
            const activeReactions = REACTION_TYPES.filter(
              (r) => (post.reactions?.[r] || 0) > 0
            ).sort((a, b) => (post.reactions?.[b] || 0) - (post.reactions?.[a] || 0));

            const myRxMeta = post.myReaction
              ? REACTION_META[post.myReaction]
              : null;

            return (
              <article
                id={`post-${post.id}`}
                key={post.id}
                className="overflow-visible rounded-3xl border border-white/10 bg-[#141821]"
              >
                {/* Post Header (Clicking author opens their Member Profile!) */}
                <div className="flex items-start justify-between gap-2 p-4 pb-2.5">
                  <button
                    type="button"
                    onClick={() => onViewMemberProfile?.(post.authorId)}
                    className="flex items-center gap-3 min-w-0 text-left group"
                  >
                    {post.authorAvatarUrl ? (
                      <img
                        src={post.authorAvatarUrl}
                        alt={post.authorName}
                        className="h-10 w-10 shrink-0 rounded-full border border-white/15 object-cover transition group-hover:border-[#e5b454]"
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
                        <p className="truncate text-sm font-extrabold text-white group-hover:text-[#e5b454]">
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
                        {post.postType !== "GENERAL"
                          ? ` • ${post.postType}`
                          : ""}
                      </p>
                    </div>
                  </button>

                  {isOwnerOrMod && (
                    <div className="flex shrink-0 items-center gap-1">
                      {canModerate && (
                        <button
                          onClick={() =>
                            handleModeratePost(post.id, "TOGGLE_PIN")
                          }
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
                {post.content && (
                  <div className="px-4 pb-3">
                    <p className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
                      {post.content}
                    </p>
                  </div>
                )}

                {/* Post Video Player (Uploaded Clip OR YouTube/FB/MP4 Embed!) */}
                {post.videoUrl && (
                  <div className="border-y border-white/5 bg-black">
                    {post.videoUrl.startsWith("data:video/") ||
                    /\.(mp4|webm|mov)(\?|$)/i.test(post.videoUrl) ? (
                      <video
                        src={post.videoUrl}
                        controls
                        playsInline
                        className="max-h-96 w-full bg-black"
                      />
                    ) : getEmbedUrl(post.videoUrl) ? (
                      <div className="aspect-video w-full">
                        <iframe
                          src={getEmbedUrl(post.videoUrl)!}
                          title={`${post.authorName} video`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      </div>
                    ) : (
                      <div className="p-4 text-center">
                        <a
                          href={post.videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-extrabold text-[#090b10]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Watch Shared Video
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {/* Facebook-Style Multi-Photo Grid (Click ANY photo to open Full-Screen Lightbox!) */}
                {postImages.length > 0 && (
                  <div className="border-y border-white/5 bg-black">
                    {postImages.length === 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            images: postImages,
                            index: 0,
                            caption: post.authorName,
                          })
                        }
                        className="block w-full"
                      >
                        <img
                          src={postImages[0]}
                          alt="Church wall post"
                          className="max-h-96 w-full object-contain"
                        />
                      </button>
                    ) : postImages.length === 3 ? (
                      <div className="grid grid-cols-2 gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              images: postImages,
                              index: 0,
                              caption: post.authorName,
                            })
                          }
                          className="col-span-2 block overflow-hidden"
                        >
                          <img
                            src={postImages[0]}
                            alt="Post photo 1"
                            className="h-56 w-full object-cover transition hover:opacity-95"
                          />
                        </button>
                        {postImages.slice(1, 3).map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() =>
                              setLightbox({
                                images: postImages,
                                index: i + 1,
                                caption: post.authorName,
                              })
                            }
                            className="block overflow-hidden"
                          >
                            <img
                              src={src}
                              alt={`Post photo ${i + 2}`}
                              className="h-40 w-full object-cover transition hover:opacity-95"
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-0.5">
                        {postImages.slice(0, 4).map((src, i) => {
                          const extraCount =
                            i === 3 && postImages.length > 4
                              ? postImages.length - 4
                              : 0;
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  images: postImages,
                                  index: i,
                                  caption: post.authorName,
                                })
                              }
                              className="relative block overflow-hidden"
                            >
                              <img
                                src={src}
                                alt={`Post photo ${i + 1}`}
                                className="h-44 w-full object-cover transition hover:opacity-95"
                              />
                              {extraCount > 0 && (
                                <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-xl font-extrabold text-white">
                                  +{extraCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Reaction & Comment Summary Strip (Like Facebook!) */}
                {(post.likeCount > 0 || post.comments.length > 0) && (
                  <div className="flex items-center justify-between px-4 py-2 text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5">
                      {post.likeCount > 0 && (
                        <>
                          <span className="flex -space-x-1 text-sm">
                            {activeReactions.slice(0, 4).map((r) => (
                              <span
                                key={r}
                                title={`${REACTION_META[r].label}: ${post.reactions[r]}`}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0b0e15] ring-1 ring-[#141821]"
                              >
                                {REACTION_META[r].emoji}
                              </span>
                            ))}
                          </span>
                          <span className="font-semibold text-slate-300">
                            {post.likeCount}
                          </span>
                        </>
                      )}
                    </div>
                    {post.comments.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsId(commentsOpen ? null : post.id)
                        }
                        className="hover:text-white hover:underline"
                      >
                        {post.comments.length}{" "}
                        {post.comments.length === 1 ? "comment" : "comments"}
                      </button>
                    )}
                  </div>
                )}

                {/* Facebook-Style 5-Reaction Bar + Comment + Share */}
                <div className="relative border-t border-white/10 px-2 py-1.5">
                  {/* Floating 5-Reaction Emoji Picker */}
                  {pickerOpen && isMember && (
                    <div className="absolute -top-14 left-3 z-20 flex items-center gap-1 rounded-full border border-[#e5b454]/40 bg-[#0d111a]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
                      {REACTION_TYPES.map((r) => {
                        const meta = REACTION_META[r];
                        const isPicked = post.myReaction === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => handleReact(post.id, r)}
                            className={`flex flex-col items-center rounded-full px-2 py-1 transition hover:scale-125 ${
                              isPicked ? "bg-[#e5b454]/20 ring-1 ring-[#e5b454]" : ""
                            }`}
                            title={meta.label}
                          >
                            <span className="text-lg leading-none">
                              {meta.emoji}
                            </span>
                            <span className="mt-0.5 text-[9px] font-bold text-slate-300">
                              {meta.label}
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setReactionPickerPostId(null)}
                        className="ml-1 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-3 text-xs font-bold">
                    <button
                      type="button"
                      disabled={!isMember}
                      onClick={() =>
                        setReactionPickerPostId(pickerOpen ? null : post.id)
                      }
                      className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition ${
                        myRxMeta
                          ? myRxMeta.colorClass
                          : "text-slate-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {myRxMeta ? (
                        <>
                          <span className="text-base leading-none">
                            {myRxMeta.emoji}
                          </span>
                          <span>{myRxMeta.label}</span>
                        </>
                      ) : (
                        <>
                          <ThumbsUp className="h-4 w-4" />
                          <span>React</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsId(commentsOpen ? null : post.id)
                      }
                      className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-slate-300 transition hover:bg-white/5 hover:text-white"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Comment</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSharePost(post)}
                      className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-slate-300 transition hover:bg-white/5 hover:text-[#e5b454]"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>
                        {shareToastPostId === post.id ? "Copied!" : "Share"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Comments Drawer (Facebook-Style with Comment Reactions & Nested Replies!) */}
                {commentsOpen && (
                  <div className="rounded-b-3xl border-t border-white/10 bg-[#0d1119] p-3.5 space-y-3">
                    {post.comments.length === 0 ? (
                      <p className="text-center text-[11px] text-slate-500">
                        No comments yet. Write an encouraging reply!
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {post.comments
                          .filter((c) => !c.parentCommentId)
                          .map((c) => {
                            const replies = post.comments.filter(
                              (r) => r.parentCommentId === c.id
                            );
                            const renderCommentBubble = (
                              item: typeof c,
                              isReply: boolean
                            ) => {
                              const rxMap = item.reactions || {};
                              const rxValues = Object.values(rxMap);
                              const myCommentRx =
                                currentUserId && rxMap[currentUserId]
                                  ? REACTION_META[rxMap[currentUserId]]
                                  : null;
                              const pickerVisible =
                                commentReactionPickerId === item.id;

                              return (
                                <div
                                  key={item.id}
                                  className={`relative flex items-start gap-2 ${
                                    isReply ? "ml-8" : ""
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onViewMemberProfile?.(item.authorId)
                                    }
                                    className="shrink-0"
                                  >
                                    {item.authorAvatarUrl ? (
                                      <img
                                        src={item.authorAvatarUrl}
                                        alt={item.authorName}
                                        className={`mt-0.5 rounded-full object-cover ${
                                          isReply ? "h-6 w-6" : "h-7 w-7"
                                        }`}
                                      />
                                    ) : (
                                      <div
                                        className={`mt-0.5 flex items-center justify-center rounded-full bg-white/10 text-[10px] font-extrabold text-[#e5b454] ${
                                          isReply ? "h-6 w-6" : "h-7 w-7"
                                        }`}
                                      >
                                        {item.authorName
                                          .slice(0, 2)
                                          .toUpperCase()}
                                      </div>
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="relative rounded-2xl bg-[#141821] px-3 py-2">
                                      <p className="text-[11px] font-bold text-white">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onViewMemberProfile?.(item.authorId)
                                          }
                                          className="hover:text-[#e5b454]"
                                        >
                                          {item.authorName}
                                        </button>{" "}
                                        <span className="font-normal text-[10px] text-slate-500">
                                          • {formatDateTime(item.createdAt)}
                                        </span>
                                      </p>
                                      <p className="mt-0.5 text-xs text-slate-200">
                                        {item.content}
                                      </p>

                                      {rxValues.length > 0 && (
                                        <span className="mt-1 inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-[#0b0e15] px-1.5 py-0.5 text-[10px] text-slate-300">
                                          {Array.from(new Set(rxValues))
                                            .slice(0, 3)
                                            .map((r) => (
                                              <span key={r}>
                                                {REACTION_META[r].emoji}
                                              </span>
                                            ))}
                                          <span className="ml-0.5 font-bold">
                                            {rxValues.length}
                                          </span>
                                        </span>
                                      )}
                                    </div>

                                    {/* Comment Actions: React | Reply */}
                                    {isMember && (
                                      <div className="relative flex items-center gap-3 pl-2 text-[10px] font-bold text-slate-400">
                                        {pickerVisible && (
                                          <div className="absolute -top-11 left-0 z-20 flex items-center gap-1 rounded-full border border-[#e5b454]/40 bg-[#0d111a] px-2 py-1 shadow-xl">
                                            {REACTION_TYPES.map((r) => (
                                              <button
                                                key={r}
                                                type="button"
                                                onClick={() =>
                                                  handleReactComment(
                                                    post.id,
                                                    item.id,
                                                    r
                                                  )
                                                }
                                                className="rounded-full px-1 text-base transition hover:scale-125"
                                                title={REACTION_META[r].label}
                                              >
                                                {REACTION_META[r].emoji}
                                              </button>
                                            ))}
                                          </div>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() =>
                                            setCommentReactionPickerId(
                                              pickerVisible ? null : item.id
                                            )
                                          }
                                          className={
                                            myCommentRx
                                              ? myCommentRx.colorClass
                                              : "hover:text-white"
                                          }
                                        >
                                          {myCommentRx
                                            ? `${myCommentRx.emoji} ${myCommentRx.label}`
                                            : "React"}
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() =>
                                            setReplyingToByPost((prev) => ({
                                              ...prev,
                                              [post.id]: {
                                                commentId: item.id,
                                                authorName: item.authorName,
                                              },
                                            }))
                                          }
                                          className="inline-flex items-center gap-1 hover:text-[#e5b454]"
                                        >
                                          <Reply className="h-3 w-3" />
                                          Reply
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            };

                            return (
                              <div key={c.id} className="space-y-2">
                                {renderCommentBubble(c, false)}
                                {replies.map((r) =>
                                  renderCommentBubble(r, true)
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}

                    {commentError[post.id] && (
                      <p className="text-[11px] font-semibold text-rose-300">
                        {commentError[post.id]}
                      </p>
                    )}

                    {replyingToByPost[post.id] && (
                      <div className="flex items-center justify-between rounded-xl border border-[#e5b454]/30 bg-[#141821] px-3 py-1.5 text-[11px]">
                        <span className="text-slate-300">
                          Replying to{" "}
                          <strong className="text-[#e5b454]">
                            {replyingToByPost[post.id]?.authorName}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setReplyingToByPost((prev) => ({
                              ...prev,
                              [post.id]: null,
                            }))
                          }
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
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
                          placeholder={
                            replyingToByPost[post.id]
                              ? `Reply to ${replyingToByPost[post.id]?.authorName}...`
                              : "Write an encouraging comment..."
                          }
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

      {/* FULL-SCREEN PHOTO LIGHTBOX */}
      {lightbox && (
        <PhotoLightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          caption={lightbox.caption}
          onClose={() => setLightbox(null)}
        />
      )}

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
              Paste your YouTube Live or Facebook Live link below — it will
              appear immediately as a playable{" "}
              <strong className="text-rose-300">LIVE NOW</strong> player on your
              Church Home Page!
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

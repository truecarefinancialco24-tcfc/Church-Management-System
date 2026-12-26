export const REACTION_TYPES = [
  "LIKE",
  "HEART",
  "HUG",
  "PRAYER",
  "FUNNY",
] as const;

export type ReactionType = (typeof REACTION_TYPES)[number];

export const REACTION_META: Record<
  ReactionType,
  { emoji: string; label: string; colorClass: string }
> = {
  LIKE: { emoji: "👍", label: "Like", colorClass: "text-sky-400" },
  HEART: { emoji: "❤️", label: "Heart", colorClass: "text-rose-400" },
  HUG: { emoji: "🤗", label: "Hug", colorClass: "text-amber-300" },
  PRAYER: { emoji: "🙏", label: "Prayer", colorClass: "text-[#e5b454]" },
  FUNNY: { emoji: "😂", label: "Funny", colorClass: "text-yellow-300" },
};

export function normalizeReaction(value?: string | null): ReactionType {
  if (
    value &&
    (REACTION_TYPES as readonly string[]).includes(value.toUpperCase())
  ) {
    return value.toUpperCase() as ReactionType;
  }
  return "LIKE";
}

export function parsePostImages(
  imageUrl?: string | null,
  imageUrls?: string | null
): string[] {
  const result: string[] = [];
  if (imageUrls) {
    try {
      const parsed = JSON.parse(imageUrls);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string" && item.trim()) {
            result.push(item.trim());
          }
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }
  if (result.length === 0 && imageUrl && imageUrl.trim()) {
    result.push(imageUrl.trim());
  }
  return result;
}

export function summarizeReactions(
  likes: Array<{ userId: string; reaction?: string | null }>,
  currentUserId?: string | null
): {
  likeCount: number;
  hasLiked: boolean;
  myReaction: ReactionType | null;
  reactions: Record<ReactionType, number>;
} {
  const reactions: Record<ReactionType, number> = {
    LIKE: 0,
    HEART: 0,
    HUG: 0,
    PRAYER: 0,
    FUNNY: 0,
  };
  let myReaction: ReactionType | null = null;

  for (const like of likes) {
    const r = normalizeReaction(like.reaction);
    reactions[r] = (reactions[r] || 0) + 1;
    if (currentUserId && like.userId === currentUserId) {
      myReaction = r;
    }
  }

  return {
    likeCount: likes.length,
    hasLiked: myReaction !== null,
    myReaction,
    reactions,
  };
}

export function parseCommentReactions(
  raw?: string | null
): Record<string, ReactionType> {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: Record<string, ReactionType> = {};
    for (const [uid, val] of Object.entries(obj)) {
      if (typeof val === "string") {
        out[uid] = normalizeReaction(val);
      }
    }
    return out;
  } catch {
    return {};
  }
}

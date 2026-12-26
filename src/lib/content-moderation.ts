/**
 * Church Community Content Moderation Guard
 * Blocks English, Tagalog, and Cebuano/Bisaya profanity, sexually explicit / NSFW terms,
 * adult/gambling URLs, and suspicious filenames to keep church walls safe for families & kids.
 */

export interface TextModerationResult {
  allowed: boolean;
  reason?: string;
  category?: "PROFANITY" | "NSFW_EXPLICIT" | "RESTRICTED_LINK";
}

// Whole-word or stem-matched restricted words (English, Tagalog, Cebuano/Bisaya)
const PROFANITY_WORDS = [
  // English profanity & slurs
  "fuck",
  "fucking",
  "fucked",
  "fucker",
  "motherfucker",
  "shit",
  "bullshit",
  "bitch",
  "bitches",
  "asshole",
  "bastard",
  "cunt",
  "dickhead",
  "whore",
  "slut",
  "crap",
  "stfu",
  "wtf",
  // Tagalog profanity
  "putangina",
  "putang ina",
  "tangina",
  "tang ina",
  "puta",
  "pota",
  "potangina",
  "gago",
  "gaga",
  "tanga",
  "ulol",
  "tarantado",
  "pakyu",
  "pakshet",
  "punyeta",
  "hinayupak",
  "hayop ka",
  "kupal",
  "bwisit",
  "leche",
  "letse",
  "bobo",
  "inutil",
  // Cebuano / Bisaya profanity
  "yawa",
  "yawaa",
  "piste",
  "pisti",
  "pistiha",
  "giatay",
  "atay",
  "buang",
  "boang",
  "animal ka",
  "linti",
  "peste",
  "kayata",
  "yati",
  "bogo",
  "bugo",
  "bulok",
  "amaw",
];

const NSFW_EXPLICIT_WORDS = [
  // English explicit / nudes / adult
  "nude",
  "nudes",
  "naked",
  "porn",
  "porno",
  "pornography",
  "xxx",
  "hentai",
  "onlyfans",
  "sex",
  "sexytime",
  "boobs",
  "tits",
  "nipples",
  "penis",
  "vagina",
  "pussy",
  "cock",
  "dildo",
  "masturbate",
  "orgasm",
  "horny",
  "erotic",
  "escort",
  "stripper",
  "nsfw",
  "blowjob",
  "handjob",
  "cumshot",
  // Tagalog & Bisaya explicit / sexual
  "kantot",
  "kantutan",
  "jakol",
  "jabol",
  "libog",
  "malibog",
  "pokpok",
  "burat",
  "puki",
  "puke",
  "titi",
  "suso",
  "pekpek",
  "hubad",
  "boldstar",
  "scandal",
  "chupa",
  "tsupa",
  "iyot",
  "iyutan",
  "kayat",
  "bilat",
  "oten",
  "utin",
  "luso",
  "bigaon",
  "uwagan",
  "bastos",
  "hubo",
  "torjak",
  "fingerin",
];

const RESTRICTED_LINK_DOMAINS = [
  "pornhub",
  "xvideos",
  "xnxx",
  "redtube",
  "xhamster",
  "onlyfans",
  "chaturbate",
  "brazzers",
  "youporn",
  "spankbang",
  "pinayflix",
  "pinayscandal",
  "scatter",
  "sabong",
  "onlinecasino",
  "bet88",
];

function normalizeForScan(input: string): string {
  return input
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[*_.\-]+/g, " ")
    // Collapse exaggerated repeated letters (e.g. "fuuuuck" -> "fuuck", then also test single-collapsed)
    .replace(/\s+/g, " ")
    .trim();
}

function collapseRepeats(input: string): string {
  return input.replace(/(.)\1{2,}/g, "$1");
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsRestrictedTerm(text: string, terms: string[]): boolean {
  const normalized = normalizeForScan(text);
  const collapsed = collapseRepeats(normalized);
  const compact = collapsed.replace(/\s+/g, "");

  for (const term of terms) {
    const cleanTerm = term.toLowerCase();
    // Multi-word phrase check
    if (cleanTerm.includes(" ")) {
      if (normalized.includes(cleanTerm) || collapsed.includes(cleanTerm)) {
        return true;
      }
      continue;
    }

    // Word-boundary regex check to avoid false positives on innocent words
    // (e.g. "assess", "classic", "class", "Saturday")
    const rx = new RegExp(`(?:^|[^a-z])${escapeRegex(cleanTerm)}(?:$|[^a-z])`, "i");
    if (rx.test(normalized) || rx.test(collapsed)) {
      return true;
    }

    // For longer explicit/profanity words (>= 5 chars), also catch spaced-out evasion (e.g., "p o r n h u b", "p u t a n g i n a")
    if (cleanTerm.length >= 5 && compact.includes(cleanTerm)) {
      return true;
    }
  }
  return false;
}

export function moderatePostText(text: string): TextModerationResult {
  if (!text || !text.trim()) {
    return { allowed: true };
  }

  const lower = text.toLowerCase();
  for (const domain of RESTRICTED_LINK_DOMAINS) {
    if (lower.includes(domain)) {
      return {
        allowed: false,
        category: "RESTRICTED_LINK",
        reason:
          "Restricted adult or gambling links are not allowed on the church community page.",
      };
    }
  }

  if (containsRestrictedTerm(text, NSFW_EXPLICIT_WORDS)) {
    return {
      allowed: false,
      category: "NSFW_EXPLICIT",
      reason:
        "Your post contains explicit or inappropriate words that are restricted on this church page.",
    };
  }

  if (containsRestrictedTerm(text, PROFANITY_WORDS)) {
    return {
      allowed: false,
      category: "PROFANITY",
      reason:
        "Bad words or offensive language are not allowed on this church community page. Let's keep our words uplifting and Christ-honoring.",
    };
  }

  return { allowed: true };
}

export function checkImageFileNameSafety(fileName?: string | null): TextModerationResult {
  if (!fileName) return { allowed: true };
  const cleaned = fileName.replace(/[_\-.]+/g, " ");
  return moderatePostText(cleaned);
}

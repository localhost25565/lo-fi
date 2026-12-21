/**
 * The name filter for player and pet names. Runs on the device (so it works
 * offline) and, once online features exist, on the server again before a name
 * goes online. Plain logic, no browser or server APIs.
 *
 * Kept simple: names are short, made of letters, numbers, spaces, hyphens and
 * apostrophes; they can't be rude (a small word list, checked after undoing
 * common letter swaps like "5h1t"), and they can't look like contact details
 * (long runs of digits, web or email addresses), since names are never a way
 * to reach another player.
 */

export const NAME_MIN = 1;
export const NAME_MAX = 16;

export type NameCheck =
  | { ok: true; name: string }
  | { ok: false; reason: "empty" | "too-long" | "characters" | "not-allowed" | "contact" };

/** Rude words caught anywhere in a name, even inside other words. Lowercase, letters only. */
const BLOCK_ANYWHERE: readonly string[] = [
  "fuck",
  "shit",
  "bitch",
  "bastard",
  "asshole",
  "dickhead",
  "wank",
  "whore",
  "slut",
  "nigger",
  "nigga",
  "faggot",
  "retard",
  "penis",
  "vagina",
  "porn",
  "dildo",
  "rapist",
  "nazi",
  "hitler",
  "pussy",
  "bollock",
  "twat",
];

/**
 * Short rude words caught only as a whole word, so ordinary names that
 * happen to contain them still pass ("Cassie", "Dickens", "Scunthorpe").
 */
const BLOCK_WORD: readonly string[] = [
  "ass",
  "arse",
  "cock",
  "dick",
  "fag",
  "tit",
  "tits",
  "cum",
  "sex",
  "sexy",
  "rape",
  "piss",
  "crap",
  "damn",
  "hell",
  "kill",
  "die",
  "fu",
  "wtf",
  "stfu",
  "nude",
  "cunt",
  "cunts",
  "boob",
  "boobs",
  "kys",
];

/** Common look-alike swaps, undone before checking. */
const SWAPS: Readonly<Record<string, string>> = {
  "0": "o",
  "1": "i",
  "!": "i",
  "|": "i",
  "3": "e",
  "4": "a",
  "@": "a",
  "5": "s",
  $: "s",
  "7": "t",
  "8": "b",
  "9": "g",
};

/** Letters (any script), numbers, spaces, hyphens and apostrophes. */
const ALLOWED = /^[\p{L}\p{N} '’-]+$/u;

/** Tidies a name: trims, joins runs of spaces, and normalizes Unicode. */
export function tidyName(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Undoes swaps and accents, lowercases, and keeps letters only (for matching). */
function plain(text: string): string {
  let out = "";
  for (const char of text.toLowerCase().normalize("NFD")) {
    const swapped = SWAPS[char] ?? char;
    if (/[a-z]/.test(swapped)) out += swapped;
    else if (swapped === " " || swapped === "-" || swapped === "'" || swapped === "’") out += " ";
  }
  return out;
}

/** Repeated letters squeezed ("shiiit" → "shit"). */
function squeeze(text: string): string {
  return text.replace(/(.)\1+/g, "$1");
}

/** Checks a player or pet name. On success, returns the tidied name to use. */
export function checkName(raw: string): NameCheck {
  const name = tidyName(raw);
  if (name.length < NAME_MIN) return { ok: false, reason: "empty" };
  if ([...name].length > NAME_MAX) return { ok: false, reason: "too-long" };
  if (/\d{4,}/.test(name.replace(/[\s-]/g, ""))) return { ok: false, reason: "contact" };
  if (/(www|http|\.com|\.net|\.org)/i.test(raw) || (raw.includes("@") && /\w@\w/.test(raw))) {
    return { ok: false, reason: "contact" };
  }
  // Look-alike characters count as letters for matching, but only these may appear in a name.
  const swappable = name.replace(/[0-9!|@$]/g, "a");
  if (!ALLOWED.test(swappable)) return { ok: false, reason: "characters" };

  const words = plain(name).split(" ").filter(Boolean);
  const joined = words.join("");
  for (const text of [joined, squeeze(joined)]) {
    for (const bad of BLOCK_ANYWHERE)
      if (text.includes(bad)) return { ok: false, reason: "not-allowed" };
  }
  for (const word of words) {
    for (const form of [word, squeeze(word)]) {
      if (BLOCK_WORD.includes(form)) return { ok: false, reason: "not-allowed" };
    }
  }
  return { ok: true, name };
}

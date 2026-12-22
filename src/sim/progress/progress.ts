import { HABITAT_UNLOCK_LEVELS, XP_STEP } from "../../content/progress.ts";

export type ProgressJSON = { xp?: number; habitatsAdded?: number };

/** Total XP needed to reach a level (level 1 needs none). */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level)) - 1;
  return (XP_STEP * n * (n + 1)) / 2;
}

/** The level a total of XP reaches. */
export function levelFor(xp: number): number {
  if (!(xp > 0)) return 1;
  // Solved directly (counting up one level at a time takes forever for a huge number in a save),
  // then nudged past any rounding.
  let level = Math.max(1, Math.floor((Math.sqrt(1 + (8 * xp) / XP_STEP) + 1) / 2));
  for (let i = 0; i < 4 && level > 1 && xpForLevel(level) > xp; i++) level--;
  for (let i = 0; i < 4 && xpForLevel(level + 1) <= xp; i++) level++;
  return level;
}

/**
 * XP and levels. XP only comes from care (there is no way to add it from the
 * shop or the wallet); levels unlock new habitats (content/progress.ts).
 */
export class Progress {
  #xp = 0;
  /** Habitats added with unlocks so far. */
  habitatsAdded = 0;

  get xp(): number {
    return this.#xp;
  }

  get level(): number {
    return levelFor(this.#xp);
  }

  /** How far through the current level, 0 to 1. */
  get levelProgress(): number {
    const level = this.level;
    const from = xpForLevel(level);
    return (this.#xp - from) / (xpForLevel(level + 1) - from);
  }

  /** Habitats unlocked by the levels reached so far. */
  get habitatsUnlocked(): number {
    const level = this.level;
    return HABITAT_UNLOCK_LEVELS.filter((at) => at <= level).length;
  }

  /** Unlocked habitats not yet added to the home map. */
  get habitatsReady(): number {
    return Math.max(0, this.habitatsUnlocked - this.habitatsAdded);
  }

  /** Adds XP earned by care. Returns the levels gained (usually 0). */
  earn(amount: number): number {
    if (!(amount > 0) || !Number.isFinite(amount)) return 0;
    const before = this.level;
    this.#xp += amount;
    return this.level - before;
  }

  toJSON(): ProgressJSON {
    const json: ProgressJSON = {};
    if (this.#xp !== 0) json.xp = this.#xp;
    if (this.habitatsAdded !== 0) json.habitatsAdded = this.habitatsAdded;
    return json;
  }

  static fromJSON(json: ProgressJSON): Progress {
    const progress = new Progress();
    progress.#xp = Math.max(0, json.xp ?? 0);
    progress.habitatsAdded = Math.max(0, json.habitatsAdded ?? 0);
    return progress;
  }
}

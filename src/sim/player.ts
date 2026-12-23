import { type NameCheck, checkName } from "../../shared/nameFilter.ts";
import { LOOK_PRESETS, LOOK_SLOTS } from "../content/character.ts";
import { TOUR_STEPS, type Tip, type TourStep } from "./onboarding.ts";

/** The character's slots: each holds one part (a style) in one color. */
export type LookSlot = "skin" | "hair" | "hat" | "glasses" | "top" | "bottoms" | "shoes";
export type LookPart = { style: string; color: string };
export type CharacterLook = Record<LookSlot, LookPart>;

export const LOOK_SLOT_IDS: readonly LookSlot[] = [
  "skin",
  "hair",
  "hat",
  "glasses",
  "top",
  "bottoms",
  "shoes",
];

/** The saved form: defaults left out. A look stores only the slots that differ from the first preset. */
export type PlayerJSON = {
  name?: string;
  /** Slot → "style/color". */
  look?: Partial<Record<LookSlot, string>>;
  /** Tour steps ("tour:feed"), the whole tour ("tour") and tips ("tip:hunger") already seen. */
  seen?: string[];
};

function defaultLook(): CharacterLook {
  return copyLook(LOOK_PRESETS[0] as CharacterLook);
}

export function copyLook(look: CharacterLook): CharacterLook {
  const copy = {} as CharacterLook;
  for (const slot of LOOK_SLOT_IDS) copy[slot] = { ...look[slot] };
  return copy;
}

/**
 * A look with every part and color checked against the content: anything
 * unknown (an old save, a part since removed) falls back to the default's.
 */
export function cleanLook(look: Partial<Record<LookSlot, Partial<LookPart>>>): CharacterLook {
  const out = defaultLook();
  for (const slot of LOOK_SLOT_IDS) {
    const spec = LOOK_SLOTS[slot];
    const part = look[slot];
    if (!part) continue;
    if (spec.styles.some((s) => s.id === part.style)) out[slot].style = part.style as string;
    if (spec.colors.some((c) => c.id === part.color)) out[slot].color = part.color as string;
  }
  return out;
}

/**
 * The player: their in-game name (through the name filter), how their
 * character looks, and which onboarding steps and tips they've seen.
 */
export class Player {
  /** "" until the player has picked one (a new game, or a save from before names). */
  name = "";
  #look: CharacterLook = defaultLook();
  #seen = new Set<string>();

  get look(): CharacterLook {
    return this.#look;
  }

  /** Sets the look, keeping only known parts and colors. */
  set look(look: CharacterLook) {
    this.#look = cleanLook(look);
  }

  /** Sets the in-game name if it passes the name filter. */
  setName(raw: string): NameCheck {
    const check = checkName(raw);
    if (check.ok) this.name = check.name;
    return check;
  }

  hasSeen(id: string): boolean {
    return this.#seen.has(id);
  }

  /** Marks something seen. True the first time (show it), false after. */
  see(id: string): boolean {
    if (this.#seen.has(id)) return false;
    this.#seen.add(id);
    return true;
  }

  /** Whether a one-time tip should show now (and marks it seen). */
  tip(tip: Tip): boolean {
    return this.see(`tip:${tip}`);
  }

  /** The tour step to show next, or null once the tour is done or skipped. */
  get tourStep(): TourStep | null {
    if (this.#seen.has("tour")) return null;
    return TOUR_STEPS.find((step) => !this.#seen.has(`tour:${step}`)) ?? null;
  }

  /** A tour step was done. The tour ends after the last one. */
  finishTourStep(step: TourStep): void {
    this.#seen.add(`tour:${step}`);
    if (this.tourStep === null) this.#seen.add("tour");
  }

  /** Skips the rest of the tour. */
  skipTour(): void {
    this.#seen.add("tour");
  }

  /** Starts the tour again from the first step (from Settings). Tips stay seen. */
  replayTour(): void {
    for (const id of [...this.#seen])
      if (id === "tour" || id.startsWith("tour:")) this.#seen.delete(id);
  }

  toJSON(): PlayerJSON {
    const json: PlayerJSON = {};
    if (this.name) json.name = this.name;
    const base = defaultLook();
    const look: Partial<Record<LookSlot, string>> = {};
    for (const slot of LOOK_SLOT_IDS) {
      const part = this.#look[slot];
      if (part.style !== base[slot].style || part.color !== base[slot].color) {
        look[slot] = `${part.style}/${part.color}`;
      }
    }
    if (Object.keys(look).length > 0) json.look = look;
    // Once the tour is done, its steps needn't be stored.
    const seen = [...this.#seen].filter(
      (id) => !(this.#seen.has("tour") && id.startsWith("tour:")),
    );
    if (seen.length > 0) json.seen = seen.sort();
    return json;
  }

  static fromJSON(json: PlayerJSON = {}): Player {
    const player = new Player();
    // A stored name passed the filter when chosen; check again in case the filter grew.
    if (json.name && checkName(json.name).ok) player.name = json.name;
    const look: Partial<Record<LookSlot, Partial<LookPart>>> = {};
    for (const slot of LOOK_SLOT_IDS) {
      const value = json.look?.[slot];
      if (typeof value !== "string") continue;
      const [style, color] = value.split("/");
      look[slot] = { style, color };
    }
    player.#look = cleanLook(look);
    for (const id of json.seen ?? []) if (typeof id === "string") player.#seen.add(id);
    return player;
  }
}

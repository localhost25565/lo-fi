import { LOOKS, PET_OPTIONS } from "../../content/animals/index.ts";
import type { PetSlot, PetSlotSpec, Variety } from "../../content/animals/options.ts";
import type { LookPart } from "../player.ts";

/**
 * How one pet looks: a style and a color for every slot its breed lets the
 * player change (content/animals/…). Looks only: nothing here changes a pet's
 * needs, health or behavior.
 */
export type PetLook = Partial<Record<PetSlot, LookPart>>;

/** The saved form: slot → "style/color", only the slots that differ from the breed's own look. */
export type PetLookJSON = Partial<Record<PetSlot, string>>;

/** The slots of a breed, in the order the customization screen shows them. */
export function petSlots(breedId: string): [PetSlot, PetSlotSpec][] {
  return Object.entries(PET_OPTIONS[breedId]?.slots ?? {}) as [PetSlot, PetSlotSpec][];
}

type BreedLook = (typeof LOOKS)[string];
type Inks = Partial<Record<PetSlotSpec["paints"][number], string>>;

/** The color of every region of a breed as it comes, by region. */
function breedInks(look: BreedLook): Inks {
  if (look.model === "quadruped") return { ...look.colors, ...look.markings };
  if (look.model === "fish") {
    const { blush: _blush, ...colors } = look.colors;
    return colors;
  }
  const { wingMarkStyle: _style, cheekSize: _size, ...colors } = look.colors;
  const inks: Inks = { ...colors, beak: look.beak.color };
  if (look.beak.cere) inks.cere = look.beak.cere;
  if (look.crest) inks.crest = look.crest.color;
  return inks;
}

function defaultPart(spec: PetSlotSpec, inks: Inks): LookPart {
  const color = inks[spec.paints[0] as PetSlotSpec["paints"][number]];
  const without = spec.styles.find((style) => style.id === "none");
  return {
    // A region the breed doesn't have by itself (a marking, a collar) starts as "none".
    style: color || !without ? (spec.styles.find((s) => s.id !== "none")?.id ?? "none") : "none",
    color: color ?? (spec.colors[0]?.id as string),
  };
}

/** How a breed looks before the player changes anything. */
export function defaultPetLook(breedId: string): PetLook {
  const breed = LOOKS[breedId];
  if (!breed) return {};
  const inks = breedInks(breed);
  return Object.fromEntries(
    petSlots(breedId).map(([slot, spec]) => [slot, defaultPart(spec, inks)]),
  );
}

/**
 * A look with every slot, style and color checked against the breed's options:
 * anything it doesn't have (an old save, an option since removed, another
 * breed's slot) falls back to the breed's own.
 */
export function cleanPetLook(
  breedId: string,
  look: Partial<Record<PetSlot, Partial<LookPart>>>,
): PetLook {
  const out = defaultPetLook(breedId);
  for (const [slot, spec] of petSlots(breedId)) {
    const wanted = look[slot];
    const part = out[slot];
    if (!wanted || !part) continue;
    if (spec.styles.some((style) => style.id === wanted.style)) part.style = wanted.style as string;
    if (spec.colors.some((color) => color.id === wanted.color)) part.color = wanted.color as string;
  }
  return out;
}

export function samePetLook(a: PetLook, b: PetLook): boolean {
  const slots = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<PetSlot>;
  return [...slots].every((slot) => samePart(a[slot], b[slot]));
}

/** Two parts look the same: without a part, its color doesn't matter. */
function samePart(a: LookPart | undefined, b: LookPart | undefined): boolean {
  if (!a || !b) return a === b;
  return a.style === b.style && (a.style === "none" || a.color === b.color);
}

/** One of the breed's real varieties. What the pet wears stays as it is in `current`. */
export function varietyLook(breedId: string, variety: Variety, current: PetLook): PetLook {
  const out = defaultPetLook(breedId);
  for (const [slot, spec] of petSlots(breedId)) {
    const color = variety.look[slot];
    const own = out[slot] as LookPart;
    if (spec.worn) out[slot] = { ...(current[slot] ?? own) };
    else if (color) out[slot] = { style: spec.styles.at(-1)?.id as string, color };
    else if (spec.styles.some((style) => style.id === "none"))
      out[slot] = { style: "none", color: own.color };
  }
  return out;
}

/** The color of every region of a pet, for drawing it. A region without a color isn't there. */
export function petInks(breedId: string, look: PetLook): Inks {
  const breed = LOOKS[breedId];
  if (!breed) throw new Error(`no look for ${breedId}`);
  const inks = breedInks(breed);
  for (const [slot, spec] of petSlots(breedId)) {
    const part = look[slot];
    if (!part) continue;
    for (const ink of spec.paints) {
      if (part.style === "none") delete inks[ink];
      else inks[ink] = part.color;
    }
  }
  return inks;
}

/** What to save of a look, or undefined when it's the breed's own. */
export function petLookToJSON(breedId: string, look: PetLook): PetLookJSON | undefined {
  const own = defaultPetLook(breedId);
  const json: PetLookJSON = {};
  for (const [slot, part] of Object.entries(look) as [PetSlot, LookPart][]) {
    if (!samePart(part, own[slot])) json[slot] = `${part.style}/${part.color}`;
  }
  return Object.keys(json).length > 0 ? json : undefined;
}

/** Reads a saved look (it may come from another player: anything unknown is left out). */
export function petLookFromJSON(breedId: string, json: unknown): PetLook {
  const look: Partial<Record<PetSlot, Partial<LookPart>>> = {};
  if (typeof json === "object" && json !== null) {
    for (const [slot] of petSlots(breedId)) {
      const value = (json as Record<string, unknown>)[slot];
      if (typeof value !== "string") continue;
      const [style, color] = value.split("/");
      look[slot] = { style, color };
    }
  }
  return cleanPetLook(breedId, look);
}

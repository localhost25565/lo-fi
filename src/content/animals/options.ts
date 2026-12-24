import type { Ink } from "../../render/models/looks.ts";
import type { PaletteColor } from "../../render/palette.ts";
import { CONTENT_TEXT } from "../../text/content.ts";
import { CLOTHES, type ColorOption, type PartOption } from "../character.ts";

/**
 * What a player can change on a pet, as data. Each breed's file lists its own
 * options, built from the slots here, with only the colors its breed or kind
 * has in real life. Saves store ids only (see sim/entities/petLook.ts), so
 * names and colors can change here without touching saves.
 */

/** Everything that can be changed on some pet. Stored in saves: never rename one. */
export type PetSlot =
  | "coat"
  | "blaze"
  | "mask"
  | "brows"
  | "bib"
  | "belly"
  | "socks"
  | "tailTip"
  | "eyes"
  | "breast"
  | "face"
  | "wingMarks"
  | "cheeks"
  | "tail"
  | "fins"
  | "finEdges"
  | "collar"
  | "bandana";

/** The tabs of the customization screen. */
export type SlotGroup = "coat" | "markings" | "eyes" | "collar" | "bandana" | "colors";

export type PetSlotSpec = {
  /** Shown beside its choices. */
  name: string;
  /** The tab it's on. */
  group: SlotGroup;
  /** One style: only its color is chosen. `none` is a pet without it. */
  styles: readonly PartOption[];
  colors: readonly ColorOption[];
  /** The regions of the model it colors. The breed's own look gives its default. */
  paints: readonly Ink[];
  /** Something worn, not part of the pet: a line on wearing it safely. */
  worn?: string;
};

/** A real variety of a breed: a color for each slot (a marking left out isn't there). */
export type Variety = { name: string; look: Partial<Record<PetSlot, PaletteColor>> };

export type PetOptions = {
  slots: Partial<Record<PetSlot, PetSlotSpec>>;
  varieties: readonly Variety[];
};

const T = CONTENT_TEXT.pets;

const PLAIN: readonly PartOption[] = [{ id: "plain", name: T.styles.plain }];
const MAYBE: readonly PartOption[] = [{ id: "none", name: T.styles.none }, ...PLAIN];

/** Named colors, by their ids in the palette. */
export function named(...ids: (keyof typeof T.colors)[]): ColorOption[] {
  return ids.map((id) => ({ id, name: T.colors[id] }));
}

/** A region every pet of the breed has: only its color changes. */
export function region(
  name: string,
  group: SlotGroup,
  paints: readonly Ink[],
  colors: readonly ColorOption[],
): PetSlotSpec {
  return { name, group, styles: PLAIN, colors, paints };
}

/** A region a pet can also be without. */
export function marking(
  name: string,
  group: SlotGroup,
  paints: readonly Ink[],
  colors: readonly ColorOption[],
): PetSlotSpec {
  return { name, group, styles: MAYBE, colors, paints };
}

type CoatMark = "blaze" | "mask" | "brows" | "bib" | "belly" | "socks" | "tailTip";

/** A dog's or cat's markings, all in the same choice of colors unless `special` says otherwise. */
export function coatMarks(
  marks: readonly CoatMark[],
  colors: readonly ColorOption[],
  special: Partial<Record<CoatMark, readonly ColorOption[]>> = {},
): Partial<Record<PetSlot, PetSlotSpec>> {
  return Object.fromEntries(
    marks.map((id) => [id, marking(T.slots[id], "markings", [id], special[id] ?? colors)]),
  );
}

/** Red comes first (what a new one starts in), so it shows beside a teal collar. */
const BANDANAS: readonly ColorOption[] = [...CLOTHES].sort(
  (a, b) => Number(b.id === "clothRed") - Number(a.id === "clothRed"),
);

/** What dogs wear: only things a real dog could wear all day. */
export const DOG_WEAR: Partial<Record<PetSlot, PetSlotSpec>> = {
  collar: {
    name: T.slots.collar,
    group: "collar",
    styles: [
      { id: "none", name: T.styles.none },
      { id: "plain", name: T.styles.plain },
      { id: "tag", name: T.styles.tag },
      { id: "bone", name: T.styles.bone },
    ],
    colors: CLOTHES,
    paints: ["collar"],
    worn: T.dogCollar,
  },
  bandana: {
    name: T.slots.bandana,
    group: "bandana",
    styles: [
      { id: "none", name: T.styles.none },
      { id: "plain", name: T.styles.plain },
      { id: "dots", name: T.styles.dots },
    ],
    colors: BANDANAS,
    paints: ["bandana"],
    worn: T.dogBandana,
  },
};

/** What cats wear: collars that open by themselves when caught on something. */
export const CAT_WEAR: Partial<Record<PetSlot, PetSlotSpec>> = {
  collar: {
    name: T.slots.collar,
    group: "collar",
    styles: [
      { id: "none", name: T.styles.none },
      { id: "plain", name: T.styles.plain },
      { id: "tag", name: T.styles.tag },
      { id: "bell", name: T.styles.bell },
    ],
    colors: CLOTHES,
    paints: ["collar"],
    worn: T.catCollar,
  },
  bandana: {
    name: T.slots.bandana,
    group: "bandana",
    styles: [
      { id: "none", name: T.styles.none },
      { id: "plain", name: T.styles.plain },
      { id: "dots", name: T.styles.dots },
    ],
    colors: BANDANAS,
    paints: ["bandana"],
    worn: T.catBandana,
  },
};

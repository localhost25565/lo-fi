/**
 * What a breed looks like, as numbers: proportions, colors and markings. Each
 * breed's data file (content/animals/…) has one; a model builder per kind turns
 * it into a shape (render/models/…). Types only. Sizes in meters; colors are
 * names from the one palette (render/palette.ts).
 */

import type { PaletteColor } from "../palette.ts";

/**
 * Markings over a coat's main color, each in its own color; leave one out for
 * a coat without it. Edges are crisp.
 */
export type Markings = {
  /** The muzzle, running up in a point between the eyes. */
  blaze?: PaletteColor;
  /** A husky's face: light cheeks, muzzle and brow spots. */
  mask?: PaletteColor;
  /** A spot over each eye. */
  brows?: PaletteColor;
  /** The chest (a cat's starts at the chin). */
  bib?: PaletteColor;
  /** The whole underside and the legs. */
  belly?: PaletteColor;
  socks?: PaletteColor;
  tailTip?: PaletteColor;
};

/** Dogs and cats (render/models/pets/…). */
export type QuadrupedLook = {
  model: "quadruped";
  /** Which body it's built on. */
  animal: "dog" | "cat";
  body: {
    /** Chest to rump. */
    length: number;
    /** Body radius across (x) and up (y). */
    width: number;
    height: number;
    /** Height of the body's middle above the ground (leg length plus a little). */
    elevation: number;
  };
  head: {
    radius: number;
    /** Muzzle length (0 for a flat face). */
    muzzle: number;
    /** Muzzle width: 0.7 is a retriever's. */
    muzzleWidth: number;
  };
  ears: { shape: "drop" | "prick"; size: number };
  tail: {
    length: number;
    radius: number;
    /** 0 carried out behind, 1 curls up over the back. */
    curl: number;
    /** Extra radius for a feathered or bushy tail. */
    plume: number;
  };
  legs: { radius: number };
  /** Extra roundness for long coats, in meters (0 for short coats). */
  fluff: number;
  colors: {
    /** The coat. */
    back: PaletteColor;
    nose: PaletteColor;
    iris: PaletteColor;
    innerEar: PaletteColor;
    /** The line of the mouth. */
    lips: PaletteColor;
  };
  /** Pupil size compared with the eye. */
  eyes?: { pupil: number };
  markings: Markings;
};

/** Budgies and cockatiels. */
export type BirdLook = {
  model: "bird";
  body: { length: number; radius: number };
  head: { radius: number };
  beak: { size: number; color: PaletteColor; cere?: PaletteColor };
  crest?: { length: number; color: PaletteColor };
  tail: { length: number; width: number };
  wing: { length: number };
  colors: {
    back: PaletteColor;
    belly: PaletteColor;
    head: PaletteColor;
    /** Back of the head (budgie barring is darker there). */
    nape: PaletteColor;
    wing: PaletteColor;
    /** Stripes across the wings (budgie barring) or a wing patch (cockatiel). */
    wingMark: PaletteColor;
    wingMarkStyle: "bars" | "patch";
    cheek: PaletteColor;
    cheekSize: number;
    tail: PaletteColor;
    legs: PaletteColor;
  };
};

/** Fish. */
export type FishLook = {
  model: "fish";
  body: { length: number; height: number; width: number };
  tail: {
    length: number;
    height: number;
    /** 0 round, 1 deeply forked. */ fork: number;
    /** Long flowing fins droop. */ flow: number;
  };
  dorsal: { length: number; height: number; start: number };
  anal: { length: number; height: number; start: number };
  pectoral: number;
  colors: {
    back: PaletteColor;
    belly: PaletteColor;
    fin: PaletteColor;
    finEdge: PaletteColor;
    /** How strongly the body blushes into the fin color toward the tail (0 to 1). */
    blush: number;
  };
};

export type Look = QuadrupedLook | BirdLook | FishLook;

/**
 * Every region of a model that takes its color from the look, by name: the
 * fields of the looks above, and what a pet wears. A model only knows which of
 * these each spot belongs to (kit/dye.ts), so other colors need no new model.
 */
export type Ink =
  | keyof QuadrupedLook["colors"]
  | keyof Markings
  | Exclude<keyof BirdLook["colors"], "wingMarkStyle" | "cheekSize">
  | "beak"
  | "cere"
  | "crest"
  | Exclude<keyof FishLook["colors"], "blush">
  | "collar"
  | "bandana"
  | "dots";

/** The color of each region. One left out isn't there: what lies under it shows. */
export type Inks = Partial<Record<Ink, PaletteColor>>;

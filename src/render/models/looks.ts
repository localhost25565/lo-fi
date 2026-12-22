/**
 * What a breed looks like, as numbers: proportions, colors and markings. Each
 * breed's data file (content/animals/…) has one; a model builder per kind turns
 * it into a shape (render/models/…). Types only. Sizes in meters; colors are
 * names from the one palette (render/palette.ts).
 */

import type { PaletteColor } from "../palette.ts";

/** Dogs and cats. */
export type QuadrupedLook = {
  model: "quadruped";
  /** Built from blended shapes (render/models/sculptedDog.ts): one seamless body. */
  sculpted?: boolean;
  body: {
    /** Chest to rump. */
    length: number;
    /** Body radius across (x) and up (y). */
    width: number;
    height: number;
    /** Height of the body's middle above the ground (leg length plus a little). */
    elevation: number;
    /** Chest size compared with the hips (deep-chested dogs are above 1). */
    chest: number;
  };
  neck: { length: number; /** Forward lean from upright, radians. */ lean: number };
  head: {
    radius: number;
    /** Muzzle length (0 for a flat face). */
    muzzle: number;
    /** Muzzle radius compared with the head. */
    muzzleWidth: number;
  };
  ears: { shape: "drop" | "prick" | "cat"; size: number };
  tail: {
    length: number;
    radius: number;
    /** 0 hangs down, 1 curls up over the back. */
    curl: number;
    /** Extra radius for a feathered or bushy tail. */
    plume: number;
  };
  legs: { radius: number };
  /** Extra roundness for long coats (0 for short coats). */
  fluff: number;
  colors: {
    back: PaletteColor;
    belly: PaletteColor;
    /** Lower face and muzzle. */
    face: PaletteColor;
    legs: PaletteColor;
    nose: PaletteColor;
    iris: PaletteColor;
    innerEar: PaletteColor;
    tailTip?: PaletteColor;
    /** How crisp the line between back and belly colors is (0 soft, 1 crisp). */
    crisp: number;
    /** Where the belly color starts, from 0 (bottom) to 1 (top of the body). */
    bellyLine: number;
  };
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
    iris: PaletteColor;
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
    /** Faint bands across the body (0 none). */
    bands: number;
    iris: PaletteColor;
  };
};

export type Look = QuadrupedLook | BirdLook | FishLook;

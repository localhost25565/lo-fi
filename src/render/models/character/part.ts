import { type Box3, BufferAttribute, type BufferGeometry, Vector3 } from "three";
import type { CharacterLook } from "../../../sim/player.ts";
import { type Mark, cutMarks } from "../../kit/marks.ts";
import type { Skin } from "../../kit/rig.ts";
import type { Sculpt } from "../../kit/sculpt.ts";

/**
 * What the character's parts share: where the body is, the areas that can be
 * colored, and how a part is handed over. A part knows its shape and which
 * area each vertex belongs to, never a color: colors are dyed on afterwards
 * (character.ts), so changing one costs nothing.
 */

/** Every colored area of the character. */
export const TINT = {
  skin: 0,
  mouth: 1,
  eye: 2,
  hair: 3,
  brow: 4,
  hairTie: 5,
  top: 6,
  cord: 7,
  bottoms: 8,
  shoes: 9,
  sole: 10,
  lace: 11,
  sock: 12,
  hat: 13,
  hatTrim: 14,
  badge: 15,
  glasses: 16,
} as const;
export type Tint = (typeof TINT)[keyof typeof TINT];

/** The body's landmarks in meters: feet on y = 0, facing +z, the head about a third of the height. */
export const BODY = {
  head: new Vector3(0, 1.2, 0),
  /** Where the head turns. */
  neck: 0.965,
  waist: 0.61,
  hips: 0.55,
  /** One side's joints (x for the character's left; mirrored for the right). */
  shoulder: new Vector3(0.109, 0.845, -0.006),
  elbow: new Vector3(0.212, 0.752, -0.008),
  wrist: new Vector3(0.304, 0.635, 0.01),
  hip: new Vector3(0.07, 0.535, 0),
  knee: new Vector3(0.076, 0.315, 0.004),
  ankle: new Vector3(0.08, 0.09, -0.008),
} as const;

/**
 * The arms are modeled held a little out, so sleeves never stick to the body.
 * These turns (radians, inward) let the upper arm and forearm hang down.
 */
export const ARM_HANG = { upper: 0.3, fore: 0.23 };

export type Bones = {
  hips: number;
  spine: number;
  head: number;
  eyes: number;
  arm: Record<Side, number>;
  fore: Record<Side, number>;
  leg: Record<Side, number>;
  shin: Record<Side, number>;
};
export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];

export type Part = {
  /** Indexed, with each vertex's area in `tint`. */
  geometry: BufferGeometry;
  skin: number | Skin;
  glossy?: boolean;
  /** The shadow casters (see `Occluder`) this part is made of, so it doesn't darken itself. */
  self?: readonly string[];
  /** How rosy each vertex is (cheeks), 0 to 1. */
  blush?: (p: Vector3) => number;
};

/**
 * Something that softly darkens the parts near it: hair over a forehead, a
 * chin over a collar. `key` tells apart the shapes one `id` can have.
 */
export type Occluder = { id: string; key: string; shape: Sculpt; bounds: Box3 };

export function occluder(id: string, key: string, shape: Sculpt): Occluder {
  return { id, key: `${id} ${key}`, shape, bounds: shape.bounds };
}

export type Style = Record<keyof CharacterLook, string>;

export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const FRONT = v(0, 0, 1);

/** A landmark on one side of the body. */
export function on(side: Side, p: Vector3): Vector3 {
  return v(p.x * side, p.y, p.z);
}

/** Marks a whole geometry as one area. */
export function tinted(geometry: BufferGeometry, tint: Tint): BufferGeometry {
  geometry.deleteAttribute("uv");
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute("tint", new BufferAttribute(new Float32Array(count).fill(tint), 1));
  return geometry;
}

/** Meshes a sculpted part in one area, with its markings cut in crisply. */
export function sculpted(sculpt: Sculpt, cell: number, tint: Tint): BufferGeometry {
  return marked(sculpt.mesh(cell), sculpt.marks, tint);
}

/** Cuts markings into a geometry; what none covers is `tint`. */
export function marked(
  geometry: BufferGeometry,
  marks: readonly Mark[],
  tint: Tint,
): BufferGeometry {
  if (marks.length === 0) return tinted(geometry, tint);
  const cut = cutMarks(geometry, marks);
  const tints = Float32Array.from(cut.regions, (region) => (region < 0 ? tint : region));
  cut.geometry.setAttribute("tint", new BufferAttribute(tints, 1));
  geometry.dispose();
  return cut.geometry;
}

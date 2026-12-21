import type { HabitatKind } from "../habitats/habitat.ts";
import type { Item, ItemData } from "./item.ts";

/**
 * Placement rules, pure math: where an item may go in a habitat.
 *
 * - Grid items (furniture, beds, gear) snap to cells and turn in 90° steps.
 * - Free items (plants, rocks, small toys) go anywhere at any angle, with a
 *   little pull toward the walls so they're easy to set down on touch.
 * - Nothing overlaps another item in the same zone, everything stays inside,
 *   and each item only goes in the habitats it suits.
 */

/** An item's footprint on the floor: a box (grid items, already turned) or a circle (free items). */
export type Footprint = {
  round: boolean;
  x: number;
  z: number;
  /** Box: half width and half depth. */
  hw: number;
  hd: number;
  /** Circle: radius. */
  r: number;
};

/** The space items go in: a habitat's size and shape. */
export type Room = {
  kind: HabitatKind;
  width: number;
  depth: number;
  /** Above 0: a round bowl, with this radius for its floor. */
  radius: number;
};

/** Grid cell size per habitat kind, in meters. */
export const GRID_CELL: Readonly<Record<HabitatKind, number>> = {
  house: 0.25,
  yard: 0.5,
  cage: 0.05,
  tank: 0.02,
};

/** Free items within this share of a cell of a wall are pulled against it. */
const PULL = 1;

const QUARTER = Math.PI / 2;

export type PlaceCheck = { ok: true } | { ok: false; reason: "wrong-home" | "outside" | "overlap" };

/** The nearest quarter turn, 0 to 3. */
export function quarterTurns(turn: number): number {
  return (((Math.round(turn / QUARTER) % 4) + 4) % 4) as number;
}

/** An item's footprint where it would sit. */
export function footprintOf(data: ItemData, x: number, z: number, turn: number): Footprint {
  const { w, d } = data.size;
  if (data.placement === "free") {
    return { round: true, x, z, hw: 0, hd: 0, r: Math.max(w, d) / 2 };
  }
  const sideways = quarterTurns(turn) % 2 === 1;
  return {
    round: false,
    x,
    z,
    hw: (sideways ? d : w) / 2,
    hd: (sideways ? w : d) / 2,
    r: 0,
  };
}

/** True if two footprints overlap (touching is fine). */
export function overlaps(a: Footprint, b: Footprint): boolean {
  const eps = 1e-6;
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r - eps;
  if (!a.round && !b.round) {
    return Math.abs(a.x - b.x) < a.hw + b.hw - eps && Math.abs(a.z - b.z) < a.hd + b.hd - eps;
  }
  const box = a.round ? b : a;
  const circle = a.round ? a : b;
  const cx = Math.max(box.x - box.hw, Math.min(circle.x, box.x + box.hw));
  const cz = Math.max(box.z - box.hd, Math.min(circle.z, box.z + box.hd));
  return Math.hypot(circle.x - cx, circle.z - cz) < circle.r - eps;
}

/** Where along z a wall item at `x` sits: flat against the back wall (or a bowl's back glass). */
function wallZ(room: Room, data: ItemData, x: number): number {
  if (room.radius > 0) {
    const reach = room.radius - Math.hypot(data.size.w, data.size.d) / 2;
    return -Math.sqrt(Math.max(0, reach * reach - x * x));
  }
  return -room.depth / 2 + data.size.d / 2;
}

/**
 * Snaps a wanted spot to where the item would really go: grid items to cells
 * (edges on grid lines from the left and back walls) and quarter turns; free
 * items kept as they are but pulled against a wall that's very near; wall
 * items flat on the back wall.
 */
export function snap(
  room: Room,
  data: ItemData,
  x: number,
  z: number,
  turn: number,
): { x: number; z: number; turn: number } {
  const cell = GRID_CELL[room.kind];
  if (data.placement === "grid") {
    const quarters = quarterTurns(turn);
    const shape = footprintOf(data, 0, 0, quarters * QUARTER);
    const left = -room.width / 2;
    const back = -room.depth / 2;
    let sx = Math.round((x - shape.hw - left) / cell) * cell + left + shape.hw;
    let sz = Math.round((z - shape.hd - back) / cell) * cell + back + shape.hd;
    if (data.zone === "wall") sz = wallZ(room, data, sx);
    // Round away float noise so saved positions stay tidy.
    sx = Math.round(sx * 1e6) / 1e6;
    sz = Math.round(sz * 1e6) / 1e6;
    return { x: sx, z: sz, turn: quarters * QUARTER };
  }
  if (data.zone === "wall") return { x, z: wallZ(room, data, x), turn };
  const r = Math.max(data.size.w, data.size.d) / 2;
  const pull = cell * PULL;
  let sx = x;
  let sz = z;
  if (room.radius > 0) {
    const dist = Math.hypot(x, z);
    const limit = room.radius - r;
    if (dist > limit - pull && dist > 1e-9) {
      sx = (x / dist) * limit;
      sz = (z / dist) * limit;
    }
  } else {
    const hw = room.width / 2 - r;
    const hd = room.depth / 2 - r;
    if (Math.abs(Math.abs(x) - hw) < pull) sx = Math.sign(x) * hw;
    if (Math.abs(Math.abs(z) - hd) < pull) sz = Math.sign(z) * hd;
  }
  return { x: sx, z: sz, turn };
}

/** Whether a footprint lies fully inside the room. */
export function inside(room: Room, shape: Footprint): boolean {
  const eps = 1e-6;
  if (room.radius > 0) {
    const reach = shape.round ? shape.r : Math.hypot(shape.hw, shape.hd);
    return Math.hypot(shape.x, shape.z) + reach <= room.radius + eps;
  }
  const hw = shape.round ? shape.r : shape.hw;
  const hd = shape.round ? shape.r : shape.hd;
  return (
    Math.abs(shape.x) + hw <= room.width / 2 + eps && Math.abs(shape.z) + hd <= room.depth / 2 + eps
  );
}

/** Whether an item may go at a spot (already snapped). `ignore` is the item being moved. */
export function checkPlacement(
  room: Room,
  items: readonly Item[],
  data: ItemData,
  x: number,
  z: number,
  turn: number,
  ignore: Item | null = null,
): PlaceCheck {
  if (!data.habitats.includes(room.kind)) return { ok: false, reason: "wrong-home" };
  const shape = footprintOf(data, x, z, turn);
  if (!inside(room, shape)) return { ok: false, reason: "outside" };
  for (const other of items) {
    if (other === ignore || other.data.zone !== data.zone) continue;
    // Hanging and wall items only clash along the wall (or above each other).
    if (overlaps(shape, footprintOf(other.data, other.x, other.z, other.turn))) {
      return { ok: false, reason: "overlap" };
    }
  }
  return { ok: true };
}

/**
 * The nearest free spot to a wanted one, searching outward on the grid (for
 * gear bought for a tank, placed for the player). Null if the room is full.
 */
export function findSpot(
  room: Room,
  items: readonly Item[],
  data: ItemData,
  x: number,
  z: number,
  turn = 0,
): { x: number; z: number; turn: number } | null {
  const cell = GRID_CELL[room.kind];
  const rings = Math.ceil(Math.max(room.width, room.depth) / cell);
  for (let ring = 0; ring <= rings; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const spot = snap(room, data, x + i * cell, z + j * cell, turn);
        if (checkPlacement(room, items, data, spot.x, spot.z, spot.turn).ok) return spot;
      }
    }
  }
  return null;
}

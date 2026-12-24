import { type Box3, type BufferGeometry, SphereGeometry, Vector3 } from "three";
import { type Dye, type Layer, dyeNumber, dyed, dyedSolid } from "../../kit/dye.ts";
import { type Mark, cutMarks } from "../../kit/marks.ts";
import { type Detail, smoothstep } from "../../kit/paint.ts";
import type { RigBuilder } from "../../kit/rig.ts";
import { type Field, Sculpt } from "../../kit/sculpt.ts";
import type { Ink } from "../looks.ts";

/**
 * What the pet builders share: smooth seamless bodies, crisp markings, and for
 * dogs and cats folded or pointed ears, paws with toes, and colored eyes, like
 * clean hand-made low-poly models. A builder names regions, never colors, and
 * cuts in every marking its animal can have: which ones show, and in what
 * colors, is decided afterwards (kit/dye.ts), for each pet.
 */

export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const SIDES = [-1, 1] as const;
export type Side = (typeof SIDES)[number];

/**
 * One marking of a coat: its region, where it is (negative inside), and how
 * dark it is compared with the region's color. Later ones lie over earlier ones.
 */
export type Marking = readonly [ink: Ink, field: Field, tone?: number];

/** A part all in one region. */
export function inked<T extends BufferGeometry>(geometry: T, ink: Ink, tone?: number): T {
  return dyedSolid(geometry, { layers: [tone === undefined ? [ink] : [ink, tone]] });
}

/** A shape used only as a marking's area. */
export function area(make: (sculpt: Sculpt) => void): Field {
  const sculpt = new Sculpt();
  make(sculpt);
  return (x, y, z) => sculpt.distance(x, y, z);
}

/** Options for a marking's shapes: they carry no bones. */
export const PLAIN = { bone: 0, region: 0 };

type Finish = {
  /** What lies under the markings: the coat's own region (and what always covers it here). */
  coat: Ink | readonly Ink[];
  markings: readonly Marking[];
  /** How far around, in meters, other parts of the body softly darken a spot. */
  reach: number;
  /** What casts that soft shade: the whole body, for parts meshed on their own. */
  body: Sculpt;
  /** Swims: no soft shade from the floor. */
  afloat?: boolean;
};

/** Meshes a sculpted part, cuts its markings in crisply and paints it. */
export function paintedMesh(
  sculpt: Sculpt,
  cell: number,
  finish: Finish,
  zone?: { box?: Box3; keep: Field },
): BufferGeometry {
  const { coat, markings, reach, body, afloat } = finish;
  const mesh = sculpt.mesh(cell, 0, zone?.box);
  if (zone) trim(mesh, zone.keep);
  const marks: Mark[] = markings.map(([, field], region) => ({ region, field }));
  const { geometry, covers } = cutMarks(mesh, marks, (x, y, z) => sculpt.distance(x, y, z));
  mesh.dispose();
  const under: Layer[] = (typeof coat === "string" ? [coat] : coat).map((ink) => [ink]);
  const known = new Map<number, number>();
  /** The dye of a spot, from the markings that cover it. */
  const dye = (cover: number) => {
    let number = known.get(cover);
    if (number === undefined) {
      const over = markings
        .filter((_, bit) => cover & (1 << bit))
        .map(([ink, , tone]): Layer => (tone === undefined ? [ink] : [ink, tone]));
      number = dyeNumber({ layers: [...under, ...over] });
      known.set(cover, number);
    }
    return number;
  };
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  return dyed(
    geometry,
    (i) => dye(covers[i] as number),
    (i) => {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const shade = body.occlusion(x, y, z, normal.getX(i), normal.getY(i), normal.getZ(i), reach);
      // Creases are softly darker, and so is where the paws meet the floor.
      const floor = afloat ? 0 : 0.12 * (1 - smoothstep(0, 0.4 * reach, y));
      return (1 - 0.34 * shade) * (1 - floor);
    },
  );
}

/** Drops every triangle that isn't wholly inside `keep` (negative inside). */
function trim(mesh: BufferGeometry, keep: Field): void {
  const position = mesh.getAttribute("position");
  const index = mesh.index?.array ?? [];
  const kept: number[] = [];
  const out = (i: number) => keep(position.getX(i), position.getY(i), position.getZ(i)) > 0;
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]] as [number, number, number];
    if (!corners.some(out)) kept.push(...corners);
  }
  mesh.setIndex(kept);
}

/** A part of the body that needs a finer mesh (the head, the paws): where it is, and boxes that hold it. */
export type Zone = { inside: Field; boxes: readonly Box3[]; cell: number };

/**
 * Meshes a whole body, some zones finer than the rest. Each piece lies on the
 * very same surface and they overlap a little, so no seam shows, even where
 * both have their longest triangles at the edge. (Each is cut
 * off flat a little further on, and the flat ends dropped.)
 */
export function addBody(
  rig: RigBuilder,
  body: Sculpt,
  zones: readonly Zone[],
  cell: number,
  soft: number,
  finish: Omit<Finish, "body">,
): void {
  const skin = body.skin(rig.bones.length, soft);
  const rest = body.copy();
  for (const { inside, boxes, cell: fine } of zones) {
    rest.field((x, y, z) => inside(x, y, z) + 4.5 * cell, { ...PLAIN, carve: true, blend: 0 });
    const part = body
      .copy()
      .field((x, y, z) => 1.5 * fine - inside(x, y, z), { ...PLAIN, carve: true, blend: 0 });
    for (const box of boxes)
      rig.add(paintedMesh(part, fine, { ...finish, body }, { box, keep: inside }), skin);
  }
  const keep: Field = (x, y, z) =>
    Math.max(...zones.map(({ inside }) => -inside(x, y, z) - 3 * cell));
  rig.add(paintedMesh(rest, cell, { ...finish, body }, { keep }), skin);
}

/** The larger of two distances, rounded over `k` where they meet: the corner of a marking. */
export function roundMax(a: number, b: number, k: number): number {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + 0.25 * h * h * k;
}

/** A tail (or any long soft shape) along a smooth path, over a chain of bones. */
export function trail(
  sculpt: Sculpt,
  path: readonly Vector3[],
  radius: (t: number) => number,
  bones: readonly number[],
  blend: number,
): void {
  const last = path.length - 1;
  for (let i = 0; i < last; i++) {
    const bone = (at: number) =>
      bones[Math.min(bones.length - 1, Math.floor((at / last) * bones.length))] as number;
    sculpt.capsule(
      path[i] as Vector3,
      radius(i / last),
      path[i + 1] as Vector3,
      radius((i + 1) / last),
      { bone: bone(i), bone2: bone(i + 1), region: 0, blend: i === 0 ? blend : 0 },
    );
  }
}

/**
 * A bent strip, like a folded ear: it follows `path`, `half(t)` wide to each
 * side along `across`, `thick(t)` thick, with round edges.
 */
export function strip(
  path: readonly Vector3[],
  across: Vector3,
  half: (t: number) => number,
  thick: (t: number) => number,
): Field {
  const last = path.length - 1;
  const steps = path.slice(0, last).map((a, i) => {
    const to = (path[i + 1] as Vector3).clone().sub(a);
    // The way along the strip as seen edge-on.
    const way = to.clone().addScaledVector(across, -to.dot(across));
    return { a, to, way, length: way.lengthSq() };
  });
  const whole = steps.reduce((sum, { way }) => sum + way.length(), 0);
  /** How far beyond the strip's side edge, measured straight out from it even where it narrows. */
  const beyond = (w: number, t: number) => {
    const slope = (half(Math.min(1, t + 0.02)) - half(Math.max(0, t - 0.02))) / (0.04 * whole);
    return Math.max(0, (Math.abs(w) - half(t)) / Math.hypot(1, slope));
  };
  return (x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < last; i++) {
      const { a, to, way, length } = steps[i] as (typeof steps)[number];
      const [px, py, pz] = [x - a.x, y - a.y, z - a.z];
      const t = Math.min(1, Math.max(0, (px * way.x + py * way.y + pz * way.z) / length));
      const [dx, dy, dz] = [px - to.x * t, py - to.y * t, pz - to.z * t];
      const w = dx * across.x + dy * across.y + dz * across.z;
      const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - w * w));
      const along = (i + t) / last;
      best = Math.min(best, Math.hypot(beyond(w, along), off) - thick(along));
    }
    return best;
  };
}

/** The end of a leg: a soft pad with four toes on the floor, melted into the body. */
export function paw(body: Sculpt, bone: number, foot: Vector3, size: number, unit: number): void {
  const { x, z } = foot;
  // Blends here are in the paw's own size, whatever scale the body is written at.
  const blend = (amount: number) => (amount * size) / unit;
  body.ellipsoid(v(x, 0.5 * size, z + 0.4 * size), v(0.86 * size, 0.6 * size, 1.05 * size), {
    bone,
    region: 0,
    blend: blend(0.6),
  });
  for (const [side, reach] of [
    [-0.63, 0.82],
    [-0.22, 1.1],
    [0.22, 1.1],
    [0.63, 0.82],
  ] as const)
    body.ellipsoid(
      v(x + side * size, 0.38 * size, z + reach * size),
      v(0.25 * size, 0.42 * size, 0.5 * size),
      { bone, region: 0, blend: blend(0.07) },
    );
}

/** Distance to a triangle with its tip at 0, 0 and its base `tall` further along, `half` wide to each side. */
function triangle(x: number, y: number, half: number, tall: number): number {
  const u = Math.abs(x);
  const t = Math.min(1, Math.max(0, (u * half + y * tall) / (half * half + tall * tall)));
  const side = (u - half * t) ** 2 + (y - tall * t) ** 2;
  const base = (u - Math.min(u, half)) ** 2 + (y - tall) ** 2;
  const inside = u * tall < y * half && y < tall;
  return Math.sqrt(Math.min(side, base)) * (inside ? -1 : 1);
}

/** A pointed ear standing on the head, a rounded triangle with its colored inside facing `facing`. */
export function pointedEar(
  base: Vector3,
  tip: Vector3,
  width: number,
  facing: Vector3,
): { shape: Sculpt; markings: Marking[] } {
  const axis = tip.clone().sub(base);
  const length = axis.length();
  axis.normalize();
  const front = facing.clone().addScaledVector(axis, -facing.dot(axis)).normalize();
  const across = new Vector3().crossVectors(axis, front);
  /** The round edge all the way round, which also gives it its thickness. */
  const edge = 0.15 * width;
  const p = new Vector3();
  const flat: Field = (x, y, z) => {
    p.set(x, y, z).sub(base);
    // The base goes on a little into the head.
    return triangle(p.dot(across), length - 2.2 * edge - p.dot(axis), 0.86 * width, 1.1 * length);
  };
  const shape = new Sculpt();
  shape.field(
    (x, y, z) => {
      const d = flat(x, y, z);
      // Cupped: the middle lies further back than the edge.
      const cup = 0.16 * width * smoothstep(0, 0.4 * width, -d);
      return Math.hypot(Math.max(0, d), p.dot(front) + cup) - edge;
    },
    PLAIN,
    { center: base.clone().addScaledVector(axis, 0.4 * length), reach: 0.75 * length + width },
  );
  const inside: Field = (x, y, z) => Math.max(flat(x, y, z), -p.dot(front) - 0.16 * width);
  return { shape, markings: [["innerEar", inside]] };
}

type EyeLook = {
  /** Pupil size compared with the eye, and how narrow it is (1 round, less for a cat's slit). */
  pupil: number;
  slit: number;
  /** Height compared with the width. */
  height: number;
  /** How far the outer corner is turned up, radians. */
  slant: number;
};

/**
 * An eye set almost flush into the face: a flat glossy lens with a dark rim, a
 * colored iris, a pupil and a small glint. `at` is on the face, `out` is the
 * way it looks, `side` which eye it is.
 */
export function addEye(
  rig: RigBuilder,
  bone: number,
  at: Vector3,
  out: Vector3,
  radius: number,
  side: Side,
  look: EyeLook,
  detail: Detail,
): void {
  const around = 18 + detail * 6;
  const place = (geometry: BufferGeometry, dye: Dye) => {
    geometry.deleteAttribute("uv");
    geometry.scale(1, look.height, 0.5);
    geometry.rotateZ(side * look.slant);
    geometry.rotateX(-Math.asin(out.y));
    geometry.rotateY(Math.atan2(out.x, out.z));
    geometry.translate(at.x, at.y, at.z);
    rig.add(dyedSolid(geometry, dye), bone, true);
  };
  /** A piece of the ball, its pole turned to look along +z. */
  const band = (from: number, to: number, rings: number) =>
    new SphereGeometry(radius, around, rings, 0, Math.PI * 2, from, to - from).rotateX(Math.PI / 2);
  const rim = 0.98;
  place(band(0, rim, 5), { layers: [["iris"]] });
  place(band(rim, 1.9, 4), { always: "eyeBlack" });
  /** A round spot lying on the ball. */
  const spot = (x: number, y: number, size: number, narrow: number, lift: number) => {
    const geometry = band(0, Math.asin(size), 4);
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i) * narrow + x * radius;
      const py = position.getY(i) + y * radius;
      const pz = Math.sqrt(Math.max(0, radius * radius - px * px - py * py));
      position.setXYZ(i, px * lift, py * lift, pz * lift);
      normal.setXYZ(i, px / radius, py / radius, pz / radius);
    }
    return geometry;
  };
  place(spot(0, 0, look.pupil, look.slit, 1.02), { always: "eyeBlack" });
  place(spot(0.24, 0.3, 0.15, 1, 1.04), { always: "white" });
}

/** A nose: a rounded pad on the end of the muzzle; `point` pulls it to a soft triangle (a cat's). */
export function addNose(
  rig: RigBuilder,
  bone: number,
  at: Vector3,
  size: Vector3,
  point: number,
  detail: Detail,
): void {
  const shape = new Sculpt();
  for (const s of SIDES)
    shape.ellipsoid(
      v(at.x + s * 0.36 * size.x, at.y + 0.14 * size.y, at.z),
      v(0.64 * size.x, 0.8 * size.y, size.z),
      { ...PLAIN, blend: 0.5 * size.x },
    );
  shape.ellipsoid(
    v(at.x, at.y - (0.24 + 0.2 * point) * size.y, at.z - 0.05 * size.z),
    v((0.72 - 0.34 * point) * size.x, 0.74 * size.y, 0.92 * size.z),
    { ...PLAIN, blend: 0.5 * size.x },
  );
  rig.add(inked(shape.mesh(size.x * (0.26 - 0.05 * detail)), "nose"), bone);
}

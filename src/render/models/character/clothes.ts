import { type BufferGeometry, Euler, Quaternion, Vector3 } from "three";
import { type Detail, smoothstep } from "../../kit/paint.ts";
import { type Skin, chain } from "../../kit/rig.ts";
import { Sculpt } from "../../kit/sculpt.ts";
import { type Section, smoothSections, sweep, tube } from "../../kit/sweep.ts";
import {
  BODY,
  type Bones,
  FRONT,
  type Occluder,
  type Part,
  SIDES,
  type Side,
  TINT,
  marked,
  occluder,
  on,
  sculpted,
  tinted,
  v,
} from "./part.ts";

/**
 * The body and what it wears: soft tubes with rounded, turned-in hems, like
 * the clothes of a clay figure. Each piece of clothing is its own part over
 * the body, so any top goes with any bottoms and shoes.
 */

const O = { bone: 0, region: 0 };
/** Grid cell per detail level, for clothes and for the finer shoes and hands. */
const CELL = [0.02, 0.0145, 0.0098] as const;
const FINE = [0.0145, 0.0105, 0.0072] as const;
/** How softly the edge of cloth is rounded over at hems and cuffs, in meters. */
const ROUND = 0.017;
/** How far around a joint the skin and cloth bend, in meters. */
const BEND = 0.02;

type Ring = { at: Vector3; rx: number; rz: number };

/**
 * A piece of cloth or a limb: smooth through its rings. `open` ends get a hem,
 * rounded over and turned in, so they look like cloth with a thickness.
 */
function cloth(
  rings: readonly Ring[],
  detail: Detail,
  sides: number,
  open: { start?: boolean; end?: boolean } = {},
): BufferGeometry {
  const sections: Section[] = smoothSections(
    rings.map((r) => ({ x: r.at.x, y: r.at.y, z: r.at.z, rx: r.rx, ry: r.rz })),
    2 + detail * 2,
  );
  const hem = (end: Section, next: Section): Section[] => {
    const out = v(end.x - next.x, end.y - next.y, end.z - next.z).normalize();
    const ring = (along: number, inset: number): Section => ({
      x: end.x + out.x * along,
      y: end.y + out.y * along,
      z: end.z + out.z * along,
      rx: end.rx - inset,
      ry: end.ry - inset,
    });
    return [ring(0.004, 0.0015), ring(0.0065, 0.006), ring(0.004, 0.012), ring(-0.012, 0.015)];
  };
  if (open.start)
    sections.unshift(...hem(sections[0] as Section, sections[1] as Section).reverse());
  if (open.end) sections.push(...hem(sections.at(-1) as Section, sections.at(-2) as Section));
  return sweep(sections, sides, FRONT);
}

const sidesOf = (detail: Detail) => 14 + detail * 5;

/** Where a limb's curve is pulled toward, so that it passes through its middle joint. */
function pullOf(joints: readonly Vector3[]): Vector3 {
  const [a, middle, b] = joints as [Vector3, Vector3, Vector3];
  return middle.clone().multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(b, -0.5);
}

/** A point along a limb, `t` 0 at its first joint and 1 at its last: one smooth bend through the middle joint. */
function along(joints: readonly Vector3[], t: number): Vector3 {
  const [a, , b] = joints as [Vector3, Vector3, Vector3];
  return a
    .clone()
    .multiplyScalar((1 - t) * (1 - t))
    .addScaledVector(pullOf(joints), 2 * t * (1 - t))
    .addScaledVector(b, t * t);
}

/**
 * Adds a smoothly bending limb or sleeve to a sculpt, as thick as the
 * (t, radius) pairs say. Its upper half follows `upper`, its lower half `lower`.
 */
function bend(
  sculpt: Sculpt,
  joints: readonly Vector3[],
  radii: readonly (readonly [number, number])[],
  options: { upper: number; lower: number; region: number; blend: number },
): void {
  const from = (radii[0] as readonly [number, number])[0];
  const to = (radii.at(-1) as readonly [number, number])[0];
  const radius = smoothRadius(radii);
  const [a, , b] = joints as [Vector3, Vector3, Vector3];
  const { region, blend } = options;
  const part = (t0: number, t1: number, bone: number, soft: number) =>
    sculpt.curve(a, pullOf(joints), b, radius, t0, t1, { bone, region, blend: soft });
  if (from < 0.5) part(from, Math.min(0.5, to), options.upper, blend);
  if (to > 0.5) part(Math.max(0.5, from), to, options.lower, from < 0.5 ? 0 : blend);
}

/** A smooth curve through (t, radius) pairs. */
function smoothRadius(radii: readonly (readonly [number, number])[]): (t: number) => number {
  const point = (i: number) =>
    radii[Math.min(radii.length - 1, Math.max(0, i))] as readonly [number, number];
  return (t) => {
    let i = 0;
    while (i < radii.length - 2 && t > point(i + 1)[0]) i++;
    const [t0, r0] = point(i);
    const [t1, r1] = point(i + 1);
    const w = t1 - t0;
    const u = Math.min(1, Math.max(0, (t - t0) / w));
    const [ta, ra] = point(i - 1);
    const [tb, rb] = point(i + 2);
    const m0 = ((r1 - ra) / (t1 - ta || 1)) * w;
    const m1 = ((rb - r0) / (tb - t0 || 1)) * w;
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * r0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * r1 + (u3 - u2) * m1
    );
  };
}

/** Cuts a limb's cloth straight across at `t`, with a softly rounded edge. */
function cutAcross(
  sculpt: Sculpt,
  side: Side,
  joints: readonly Vector3[],
  t: number,
  bone: number,
) {
  const cut = along(joints, t);
  const out = along(joints, t + 0.05)
    .sub(cut)
    .normalize();
  sculpt.field(
    (x, y, z) =>
      Math.max(
        (cut.x - x) * out.x + (cut.y - y) * out.y + (cut.z - z) * out.z,
        // Only on this side of the body.
        -x * side,
      ),
    { bone, region: 0, carve: true, blend: ROUND },
  );
}

const armOf = (side: Side) => [BODY.shoulder, BODY.elbow, BODY.wrist].map((p) => on(side, p));
const legOf = (side: Side) => [BODY.hip, BODY.knee, BODY.ankle].map((p) => on(side, p));

/** Rings along a limb from (t, radius) pairs. */
function limb(joints: readonly Vector3[], radii: readonly (readonly [number, number])[]): Ring[] {
  return radii.map(([t, r]) => ({ at: along(joints, t), rx: r, rz: r }));
}

const kneeSkin = (bones: Bones, side: Side): Skin =>
  chain("y", [
    { at: BODY.knee.y + 0.045, bone: bones.leg[side] },
    { at: BODY.knee.y - 0.045, bone: bones.shin[side] },
  ]);
const boneCount = (bones: Bones) => bones.shin[-1] + 1;

// ---- Arms ---------------------------------------------------------------------

/** How far the hands turn in from facing sideways, in radians. */
const HAND_TURN = 0.7;

/** A bare arm from `from` (a share of its length) down to a soft mitten of a hand with a thumb. */
function armShape(side: Side, bones: Bones, from: number): Sculpt {
  const arm = new Sculpt();
  const joints = armOf(side);
  bend(
    arm,
    joints,
    [
      // Inside a sleeve the arm starts slimmer, so its end never pokes through the cloth.
      [from, from > 0.1 ? 0.031 : 0.039],
      ...(from > 0.1 && from < 0.5 ? ([[from + 0.07, 0.0375]] as const) : []),
      ...(from < 0.5 ? ([[0.55, 0.0365]] as const) : []),
      [1, 0.0345],
    ],
    { upper: bones.arm[side], lower: bones.fore[side], region: 0, blend: 0.002 },
  );
  const hand = { bone: bones.fore[side], region: 0 };
  // The hand carries on from the forearm, its back turned a little to the front so the thumb shows.
  const w = along(joints, 1);
  const down = w.clone().sub(along(joints, 0.9)).normalize();
  const frame = new Quaternion()
    .setFromUnitVectors(v(0, -1, 0), down)
    .multiply(new Quaternion().setFromAxisAngle(v(0, 1, 0), -side * HAND_TURN));
  const at = (x: number, y: number, z: number) =>
    v(side * x, y, z)
      .applyQuaternion(frame)
      .add(w);
  const turn = new Euler().setFromQuaternion(frame);
  arm.ellipsoid(at(0.001, -0.036, 0), v(0.028, 0.05, 0.038), {
    ...hand,
    blend: 0.04,
    rotation: [turn.x, turn.y, turn.z],
  });
  for (const [z, length] of [
    [-0.0235, 0.026],
    [-0.008, 0.037],
    [0.0075, 0.037],
    [0.0225, 0.028],
  ] as const) {
    arm.capsule(at(0.001, -0.062, z), 0.016, at(-0.008, -0.072 - length, z * 0.82), 0.0142, {
      ...hand,
      blend: 0.014,
    });
  }
  arm.capsule(at(-0.002, -0.018, 0.025), 0.017, at(-0.01, -0.074, 0.054), 0.0128, {
    ...hand,
    blend: 0.016,
  });
  return arm;
}

// ---- Tops -------------------------------------------------------------------

/** Where a sleeve ends, as a share of the arm. */
const SHORT_SLEEVE = 0.45;
const LONG_SLEEVE = 0.95;
/** The bottom edge of a top, and its neckline at the front and back. */
const HEM = 0.594;
const NECK = { front: 0.926, back: 0.944 };

/** The torso, and its sleeves unless `sleeves` is 0, as one seamless piece of cloth. */
function topShape(bones: Bones, sleeves: number, hoodie: boolean): Sculpt {
  const top = new Sculpt();
  const torso = { bone: bones.spine, region: TINT.top };
  const loose = hoodie ? 0.004 : 0;
  if (sleeves > 0) {
    const long = sleeves > 0.5;
    for (const side of SIDES) {
      const arm = armOf(side);
      const cuff = 0.05 + loose * 0.6;
      bend(
        top,
        arm,
        long
          ? [
              [0, 0.048 + loose * 0.6],
              [0.5, 0.0455 + loose * 0.6],
              [0.76, 0.0465 + loose * 0.6],
              // A hoodie's cuffs gather in; other sleeves run straight to the edge.
              ...(hoodie
                ? ([
                    [0.82, cuff - 0.0045],
                    [0.88, cuff],
                  ] as const)
                : ([[0.9, 0.0465]] as const)),
              [1.04, hoodie ? cuff : 0.0475],
            ]
          : [
              [0, 0.0485],
              [0.3, 0.049],
              [0.58, 0.053],
            ],
        { upper: bones.arm[side], lower: bones.fore[side], region: TINT.top, blend: 0.002 },
      );
      cutAcross(top, side, arm, sleeves, long ? bones.fore[side] : bones.arm[side]);
    }
  }
  // Slim at the chest and a touch wider at the hem, sloping over the shoulders into the neck.
  const rings: [number, number, number][] = [
    [0.55, 0.137, 0.099],
    [0.6, 0.1355, 0.099],
    [0.66, 0.131, 0.098],
    [0.74, 0.122, 0.095],
    [0.81, 0.115, 0.09],
    [0.852, 0.11, 0.083],
    [0.888, 0.094, 0.073],
    [0.915, 0.074, 0.061],
    [0.935, 0.058, 0.0525],
    [0.96, 0.052, 0.05],
  ];
  // The hoodie gathers in softly above its waistband.
  if (hoodie)
    rings.splice(1, 2, [0.59, 0.1375, 0.101], [0.615, 0.1375, 0.101], [0.65, 0.1325, 0.098]);
  top.loft(
    v(0, 0, -0.005),
    rings.map(([y, rx, rz]) => {
      const extra = loose * smoothstep(0.94, 0.85, y);
      return [y, rx + extra, rz + extra] as const;
    }),
    { ...torso, blend: 0.011 },
  );
  // The shoulders: the sleeves flow into the neck, while the armpits keep their crease.
  if (sleeves > 0)
    for (const side of SIDES)
      top.capsule(v(side * 0.05, 0.866, -0.006), 0.05, v(side * 0.106, 0.846, -0.006), 0.05, {
        ...torso,
        blend: 0.026,
      });
  if (hoodie) {
    // The hood: a thick cowl crossing in a V on the chest and lying down the back.
    top.ellipsoid(v(0, 0.918, -0.092), v(0.08, 0.062, 0.042), {
      ...torso,
      blend: 0.024,
      rotation: [0.35, 0, 0],
    });
    const cowl = new Sculpt();
    const steps = 40;
    const at = (i: number) => {
      const a = (i / steps) * Math.PI * 2;
      const front = 0.5 - 0.5 * Math.cos(a);
      return {
        p: v(
          Math.sin(a) * (0.071 - 0.012 * front),
          0.962 - 0.094 * front ** 1.7,
          -Math.cos(a) * (0.066 + 0.01 * front) - 0.004,
        ),
        r: 0.0245 - 0.0085 * front ** 1.5,
      };
    };
    for (let i = 0; i < steps; i++) {
      const [a, b] = [at(i), at(i + 1)];
      cowl.capsule(a.p, a.r, b.p, b.r, { ...torso, blend: 0 });
    }
    top.merge(cowl, { ...torso, blend: 0.014 });
  }
  // Rounded edges at the hem and the neckline, which dips at the front.
  top.field((_x, y) => y - HEM, { ...torso, carve: true, blend: ROUND });
  const dip = hoodie ? 1.05 : (NECK.back - NECK.front) / 0.1;
  const height = hoodie ? 0.93 : (NECK.back + NECK.front) / 2;
  const even = Math.hypot(1, dip);
  if (hoodie)
    // Open inside the cowl, down to the V.
    top.ellipsoid(v(0, 0.98, 0.012), v(0.05, 0.074, 0.056), {
      ...torso,
      carve: true,
      blend: 0.008,
    });
  else
    top.field((_x, y, z) => (height - dip * (z + 0.006) - y) / even, {
      ...torso,
      carve: true,
      blend: 0.007,
    });
  return top;
}

export function topParts(style: string, bones: Bones, detail: Detail): Part[] {
  const parts: Part[] = [];
  const hoodie = style === "hoodie";
  const tank = style === "tank";
  const long = hoodie || style === "longSleeve";
  const top = topShape(bones, tank ? 0 : long ? LONG_SLEEVE : SHORT_SLEEVE, hoodie);
  if (tank) {
    // Neck and arm holes that show the shoulders.
    const skin = { bone: bones.spine, region: TINT.skin, paint: true };
    for (const s of SIDES) top.ellipsoid(v(s * 0.165, 0.9, 0), v(0.086, 0.115, 0.3), skin);
    top.ellipsoid(v(0, 0.975, 0.08), v(0.062, 0.1, 0.09), skin);
    top.ellipsoid(v(0, 0.975, -0.09), v(0.062, 0.065, 0.09), skin);
  }
  parts.push({
    geometry: sculpted(top, CELL[detail] ?? 0.015, TINT.top),
    skin: top.skin(boneCount(bones), BEND),
    // Not darkened by the legs, so its hem stays an even line.
    self: ["torso", "arm1", "arm-1", "legs"],
  });

  if (hoodie) {
    // Two short cords, hanging from the ends of the V.
    for (const s of SIDES) {
      const points = [0.878, 0.858, 0.838, 0.816].map((y, i) => {
        const x = s * (0.036 + 0.002 * i);
        return top.hit(v(x, y, 0.4), v(0, 0, -1), 0.5) ?? v(x, y, 0.1);
      });
      const cord = tube(
        [...points, (points[3] as Vector3).clone().add(v(0, -0.005, -0.001))],
        [0.0055, 0.0055, 0.0055, 0.006, 0.001],
        6 + detail * 2,
        FRONT,
      );
      parts.push({ geometry: tinted(cord, TINT.cord), skin: bones.spine });
    }
  }

  for (const side of SIDES) {
    const arm = armShape(side, bones, tank ? 0.02 : long ? 0.84 : 0.37);
    parts.push({
      geometry: sculpted(arm, FINE[detail] ?? 0.0105, TINT.skin),
      skin: arm.skin(boneCount(bones), BEND),
      self: [`arm${side}`],
    });
  }
  return parts;
}

// ---- Bottoms ----------------------------------------------------------------

/** Where shorts end, as a share of the leg. */
const SHORTS = 0.42;
const PANTS = 0.95;

/** Hips and both legs, down to `length` of the leg, as one seamless piece. */
function pantsShape(bones: Bones, length: number): Sculpt {
  const pants = new Sculpt();
  const cloth = { bone: bones.hips, region: TINT.bottoms };
  const long = length > 0.5;
  pants.ellipsoid(v(0, 0.592, -0.004), v(0.13, 0.082, 0.092), cloth);
  for (const side of SIDES) {
    bend(
      pants,
      legOf(side),
      long
        ? [
            [0, 0.0635],
            [0.45, 0.0535],
            [0.8, 0.0482],
            // A small turned-up cuff at the ankle.
            [0.85, 0.0465],
            [0.895, 0.051],
            [1.04, 0.051],
          ]
        : [
            [0, 0.067],
            [0.5, 0.064],
          ],
      { upper: bones.leg[side], lower: bones.shin[side], region: TINT.bottoms, blend: 0.03 },
    );
  }
  const end = along(legOf(1), length).y;
  pants.field((_x, y) => y - end, { ...cloth, carve: true, blend: ROUND });
  return pants;
}

export function bottomParts(style: string, boots: boolean, bones: Bones, detail: Detail): Part[] {
  const parts: Part[] = [];
  const sides = sidesOf(detail);
  const skirt = style === "skirt";
  const long = style === "pants";
  if (skirt) {
    const flare = cloth(
      [
        { at: v(0, 0.66, -0.004), rx: 0.12, rz: 0.088 },
        { at: v(0, 0.6, -0.003), rx: 0.146, rz: 0.106 },
        { at: v(0, 0.52, 0), rx: 0.17, rz: 0.134 },
        { at: v(0, 0.44, 0), rx: 0.196, rz: 0.162 },
        { at: v(0, 0.395, 0), rx: 0.21, rz: 0.176 },
      ],
      detail,
      sides * 2,
      { end: true },
    );
    // Soft folds, deeper toward the hem.
    const p = flare.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const angle = Math.atan2(p.getX(i), p.getZ(i));
      const fold = 1 + 0.022 * smoothstep(0.58, 0.4, y) * Math.sin(angle * 5);
      p.setXYZ(i, p.getX(i) * fold, y, p.getZ(i) * fold);
    }
    flare.computeVertexNormals();
    parts.push({ geometry: tinted(flare, TINT.bottoms), skin: bones.hips, self: ["legs"] });
  } else {
    const pants = pantsShape(bones, long ? PANTS : SHORTS);
    parts.push({
      geometry: sculpted(pants, CELL[detail] ?? 0.015, TINT.bottoms),
      skin: pants.skin(boneCount(bones), BEND),
      self: ["legs"],
    });
  }
  if (long) return parts;
  for (const side of SIDES) {
    const leg = legOf(side);
    parts.push({
      geometry: tinted(
        cloth(
          limb(leg, [
            [0.05, 0.053],
            [0.3, 0.05],
            [0.55, 0.0465],
            [0.8, 0.0435],
            [1, 0.04],
          ]),
          detail,
          sides,
        ),
        TINT.skin,
      ),
      skin: kneeSkin(bones, side),
      self: ["legs"],
    });
    // White socks peeking out of the shoes (boots hide them).
    if (boots) continue;
    parts.push({
      geometry: tinted(
        cloth(
          limb(leg, [
            [0.8, 0.0495],
            [0.9, 0.0485],
            [1, 0.047],
          ]),
          0,
          sides,
          { start: true },
        ),
        TINT.sock,
      ),
      skin: bones.shin[side],
      self: ["legs"],
    });
  }
  return parts;
}

// ---- Shoes ------------------------------------------------------------------

/** How far the toes turn out, in radians. */
const TOES_OUT = 0.42;

/** A chunky shoe on a thick sole, toes turned out a little. */
function shoeShape(side: Side, boots: boolean): { shoe: Sculpt; at: (p: Vector3) => Vector3 } {
  const shoe = new Sculpt();
  const ankle = on(side, BODY.ankle);
  const turn = side * TOES_OUT;
  const at = (p: Vector3) =>
    p.applyAxisAngle(new Vector3(0, 1, 0), turn).add(v(ankle.x, 0, ankle.z));
  const rotation: [number, number, number] = [0, turn, 0];
  const O2 = { ...O, region: TINT.shoes };
  // Heel, toe box and the slope of the instep.
  shoe.capsule(at(v(0, 0.06, -0.026)), 0.049, at(v(0, 0.049, 0.07)), 0.051, O2);
  shoe.ellipsoid(at(v(0, 0.048, 0.088)), v(0.054, 0.04, 0.05), { ...O2, blend: 0.02, rotation });
  shoe.capsule(
    at(v(0, boots ? 0.165 : 0.092, -0.008)),
    boots ? 0.053 : 0.047,
    at(v(0, 0.062, 0.045)),
    0.042,
    { ...O2, blend: 0.03 },
  );
  if (boots) {
    shoe.capsule(at(v(0, 0.19, -0.006)), 0.056, at(v(0, 0.07, -0.014)), 0.052, {
      ...O2,
      blend: 0.02,
    });
    shoe.box(at(v(0, 0.3, 0)), v(0.1, 0.1, 0.1), 0.003, { ...O2, carve: true, blend: 0.012 });
  }
  // The sole: rounded at toe and heel, standing out a little all the way round.
  shoe.capsule(at(v(0, 0.014, -0.024)), 0.053, at(v(0, 0.014, 0.084)), 0.0565, {
    ...O2,
    blend: 0.003,
  });
  shoe.field((_x, y) => y, { ...O2, carve: true, blend: 0.012 });
  return { shoe, at };
}

export function shoeParts(style: string, bones: Bones, detail: Detail): Part[] {
  const parts: Part[] = [];
  const boots = style === "boots";
  for (const side of SIDES) {
    const { shoe, at } = shoeShape(side, boots);
    const geometry = marked(
      shoe.mesh(FINE[detail] ?? 0.014),
      [{ region: TINT.sole, field: (_x, y) => y - 0.0295 }],
      TINT.shoes,
    );
    parts.push({ geometry, skin: bones.shin[side], self: [`shoe${side}`] });
    // Laces: short stripes across the instep, two on shoes and three up a boot.
    const turned = (p: Vector3) => p.applyAxisAngle(v(0, 1, 0), side * TOES_OUT);
    const across = turned(v(1, 0, 0));
    const inward = turned(v(0, -0.75, -0.66)).normalize();
    for (const [y, z] of boots
      ? ([
          [0.088, 0.066],
          [0.112, 0.052],
          [0.137, 0.045],
        ] as const)
      : ([
          [0.088, 0.062],
          [0.078, 0.084],
        ] as const)) {
      const points: Vector3[] = [];
      const steps = 6 + detail * 2;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * 2 - 1;
        const over = at(v(0, y, z))
          .addScaledVector(across, t * 0.025)
          .addScaledVector(inward, -0.08);
        points.push(shoe.hit(over, inward, 0.2) ?? over.addScaledVector(inward, 0.08));
      }
      const radii = points.map((_, i) => 0.0056 - 0.0018 * Math.abs((i / steps) * 2 - 1) ** 3);
      parts.push({
        geometry: tinted(tube(points, radii, 5 + detail, v(0, 1, 0)), TINT.lace),
        skin: bones.shin[side],
      });
    }
  }
  return parts;
}

// ---- Soft shadows -----------------------------------------------------------

/** Simple stand-ins for the body, for soft shadows where parts sit close together. */
export function bodyOccluders(style: { bottoms: string }): Occluder[] {
  const torso = new Sculpt();
  torso.box(v(0, 0.75, -0.004), v(0.126, 0.165, 0.094), 0.088, O);
  const occluders: Occluder[] = [occluder("torso", "", torso)];
  for (const side of SIDES) {
    const arm = new Sculpt();
    const [shoulder, elbow, wrist] = armOf(side) as [Vector3, Vector3, Vector3];
    arm.capsule(shoulder, 0.047, elbow, 0.045, O).capsule(elbow, 0.045, wrist, 0.042, O);
    occluders.push(occluder(`arm${side}`, "", arm));
    const shoe = new Sculpt();
    shoe.capsule(v(side * 0.073, 0.05, -0.03), 0.048, v(side * 0.085, 0.045, 0.075), 0.048, O);
    occluders.push(occluder(`shoe${side}`, "", shoe));
  }
  const skirt = style.bottoms === "skirt";
  const legs = new Sculpt();
  legs.capsule(v(-0.05, 0.56, 0), 0.09, v(0.05, 0.56, 0), 0.09, O);
  if (!skirt) {
    for (const side of SIDES) {
      const [hip, knee, ankle] = legOf(side) as [Vector3, Vector3, Vector3];
      legs.capsule(hip, 0.061, knee, 0.053, O).capsule(knee, 0.053, ankle, 0.049, O);
    }
  } else {
    legs.ellipsoid(v(0, 0.48, 0), v(0.18, 0.09, 0.15), O);
  }
  occluders.push(occluder("legs", skirt ? "skirt" : "", legs));
  return occluders;
}

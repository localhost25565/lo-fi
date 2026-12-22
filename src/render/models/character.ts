import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  LatheGeometry,
  Vector2,
  Vector3,
} from "three";
import type { CharacterLook } from "../../sim/player.ts";
import { type Detail, paintVertices, smoothstep } from "../kit/paint.ts";
import { ball, beadEye } from "../kit/parts.ts";
import { RigBuilder, type RigModel, type Skin, chain } from "../kit/rig.ts";
import { type Section, smoothSections, sweep, tube } from "../kit/sweep.ts";
import { type PaletteColor, palette } from "../palette.ts";

/**
 * The player's character, built in code in the soft-faceted style: a young
 * teen (about 1.6 m), with bead eyes, a small smile and rounded hands. Every
 * slot (skin, hair, top, bottoms, shoes) is its own part, so changing a slot
 * only changes that part's shape or color. Everything is one skinned mesh in
 * two groups, matte and the glossy eyes (two draw calls), posed by
 * animation/characterAnimator.ts. Meters; feet on y = 0; facing +z.
 */

/** Where the head sits and its size. */
const HEAD = new Vector3(0, 1.445, 0);
const HEAD_R = 0.12;
const HEAD_RY = 0.13;
/** Where clothes end. */
const WAIST = 0.93;
const SHORTS_END = 0.6;
const SLEEVE_END = 1.1;

const FRONT = new Vector3(0, 0, 1);
const cA = new Color();
const cB = new Color();

function hex(id: string): number {
  return palette[id as PaletteColor] ?? palette.ink;
}

/** Non-indexed and without uvs, so every part merges into one geometry. */
function ready(geometry: BufferGeometry): BufferGeometry {
  geometry.deleteAttribute("uv");
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!flat.getAttribute("normal")) flat.computeVertexNormals();
  return flat;
}

/** Paints a part one color with a gentle gradient: a little deeper toward its bottom. */
function cloth(geometry: BufferGeometry, color: number, depth = 0.12): BufferGeometry {
  geometry.computeBoundingBox();
  const minY = geometry.boundingBox?.min.y ?? 0;
  const span = Math.max(1e-6, (geometry.boundingBox?.max.y ?? 1) - minY);
  cA.setHex(color);
  cB.setHex(color).multiplyScalar(1 - depth);
  return paintVertices(geometry, (p, out) => out.lerpColors(cB, cA, (p.y - minY) / span));
}

/** Paints a part by height: `pick(y)` gives each vertex its color. */
function byHeight(geometry: BufferGeometry, pick: (p: Vector3) => number): BufferGeometry {
  return paintVertices(geometry, (p, out) => out.setHex(pick(p)));
}

/** A lathe (a profile turned around a vertical axis), leaving a gap at the front for the face. */
function lathe(
  profile: readonly [number, number][],
  segments: number,
  frontGap = 0,
): BufferGeometry {
  // Bottom to top, so the faces point outward.
  const ordered =
    (profile[0]?.[1] ?? 0) > (profile.at(-1)?.[1] ?? 0) ? [...profile].reverse() : profile;
  const points = ordered.map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(points, segments, frontGap / 2, Math.PI * 2 - frontGap);
}

/** A point (radius, height) on the hair's shell around the head, `theta` down from the crown. */
function shell(theta: number, scale = 1): [number, number] {
  return [
    HEAD_R * 1.1 * scale * Math.sin(theta),
    HEAD.y + HEAD_RY * 1.08 * scale * Math.cos(theta),
  ];
}

/** A smooth tube through a few points (arms, legs): extra rings keep color edges crisp. */
function limb(
  points: readonly { x: number; y: number; z: number }[],
  radii: readonly number[],
  radial: number,
): BufferGeometry {
  const sections = points.map((p, i) => ({ ...p, rx: radii[i] ?? 0, ry: radii[i] ?? 0 }));
  return sweep(smoothSections(sections, 4), radial, FRONT);
}

function hair(look: CharacterLook, detail: Detail): BufferGeometry[] {
  const style = look.hair.style;
  const color = hex(look.hair.color);
  const segments = 10 + detail * 4;
  const steps = 4 + detail * 2;
  const parts: BufferGeometry[] = [];
  const brow = 1.2;
  const profile = (from: number, to: number, scale = 1): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; i <= steps; i++) out.push(shell(from + ((to - from) * i) / steps, scale));
    return out;
  };

  if (style === "curly") {
    // Soft round curls over the top, back and sides; the face stays open.
    const curl = HEAD_R * 0.42;
    const spots: [number, number][] = [];
    for (let theta = 0.15; theta < 2.05; theta += 0.42) {
      const around = Math.max(1, Math.round(Math.sin(theta) * 8));
      for (let k = 0; k < around; k++) {
        const phi = (k / around) * Math.PI * 2 + theta;
        const front = Math.cos(phi);
        // Over the forehead only near the top; low down only at the sides and back.
        if (theta > 0.95 && front > -0.1) continue;
        if (theta > 0.6 && front > 0.55) continue;
        spots.push([theta, phi]);
      }
    }
    for (const [theta, phi] of spots) {
      const puff = ball(curl, detail > 1 ? 1 : 0);
      puff.translate(
        HEAD.x + Math.sin(theta) * Math.sin(phi) * HEAD_R * 1.02,
        HEAD.y + Math.cos(theta) * HEAD_RY * 1.02,
        HEAD.z + Math.sin(theta) * Math.cos(phi) * HEAD_R * 1.02,
      );
      parts.push(cloth(puff, color, 0.15));
    }
    return parts;
  }

  const close = style === "buzz" ? 0.94 : 1;
  // The crown: all the way round, down to the brow (a fringe at the front).
  parts.push(cloth(lathe(profile(0, style === "buzz" ? 1.05 : brow, close), segments), color));
  // Sides and back, open at the front for the face.
  const sideEnd = style === "bob" ? 2.45 : style === "long" ? 2.5 : style === "buzz" ? 1.65 : 1.85;
  const sides = profile(brow - 0.05, Math.min(sideEnd, 1.9), close);
  if (style === "bob" || style === "long") {
    // Falls straight down past the jaw, flaring a little at the ends.
    const [r] = shell(1.9);
    const bottom = style === "bob" ? HEAD.y - HEAD_RY * 1.05 : HEAD.y - HEAD_RY * 1.15;
    sides.push([r * 1.02, HEAD.y - HEAD_RY * 0.6], [r * 1.1, bottom], [r * 0.92, bottom - 0.01]);
  }
  parts.push(cloth(lathe(sides, segments, style === "buzz" ? 2.2 : 2.5), color));

  if (style === "long") {
    // Long hair down the back, past the shoulders.
    const back: Section[] = [
      { x: 0, y: HEAD.y + 0.02, z: -0.085, rx: 0.1, ry: 0.035 },
      { x: 0, y: HEAD.y - 0.12, z: -0.11, rx: 0.115, ry: 0.04 },
      { x: 0, y: 1.22, z: -0.12, rx: 0.11, ry: 0.035 },
      { x: 0, y: 1.12, z: -0.115, rx: 0.08, ry: 0.02 },
    ];
    parts.push(cloth(sweep(smoothSections(back, steps), 8 + detail * 2, FRONT), color));
  }
  if (style === "ponytail") {
    const tail = [
      { x: 0, y: HEAD.y + 0.03, z: -0.115 },
      { x: 0, y: HEAD.y - 0.03, z: -0.165 },
      { x: 0, y: HEAD.y - 0.13, z: -0.17 },
      { x: 0, y: HEAD.y - 0.24, z: -0.14 },
    ];
    parts.push(cloth(tube(tail, [0.03, 0.04, 0.032, 0.012], 6 + detail * 2, FRONT), color));
    const tie = ball(0.026, 0);
    tie.translate(0, HEAD.y + 0.025, -0.118);
    cB.setHex(color).multiplyScalar(0.6);
    parts.push(byHeight(tie, () => cB.getHex()));
  }
  return parts;
}

function head(look: CharacterLook, detail: Detail): BufferGeometry[] {
  const skin = hex(look.skin.color);
  const head = ball(HEAD_R, detail);
  head.scale(1, HEAD_RY / HEAD_R, 0.98);
  head.translate(HEAD.x, HEAD.y, HEAD.z);
  // Soft cheeks: a little blush blended in under the eyes.
  cA.setHex(skin);
  cB.setHex(palette.blush);
  const cheek = new Vector3();
  paintVertices(head, (p, out) => {
    out.copy(cA);
    for (const side of [-1, 1]) {
      cheek.set(HEAD.x + side * HEAD_R * 0.55, HEAD.y - 0.035, HEAD.z + HEAD_R * 0.8);
      const blush = 1 - smoothstep(0.012, 0.04, p.distanceTo(cheek));
      if (blush > 0) out.lerp(cB, blush * 0.45);
    }
  });
  const parts = [head];
  for (const side of [-1, 1]) {
    const ear = ball(0.024, 0);
    ear.scale(0.55, 1, 0.8);
    ear.translate(side * HEAD_R * 0.98, HEAD.y - 0.005, -0.005);
    parts.push(cloth(ear, skin, 0.08));
  }
  const nose = ball(0.014, 0);
  nose.scale(1, 0.85, 1);
  nose.translate(0, HEAD.y - 0.022, HEAD.z + HEAD_R * 0.97);
  parts.push(cloth(nose, skin, 0.1));
  // A small smile.
  const mouth = [
    { x: -0.026, y: HEAD.y - 0.058, z: HEAD_R * 0.86 },
    { x: 0, y: HEAD.y - 0.068, z: HEAD_R * 0.92 },
    { x: 0.026, y: HEAD.y - 0.058, z: HEAD_R * 0.86 },
  ];
  parts.push(byHeight(tube(mouth, [0.004, 0.005, 0.004], 5, FRONT), () => palette.lips));
  const neck = tube(
    [
      { x: 0, y: 1.26, z: -0.005 },
      { x: 0, y: HEAD.y - 0.07, z: 0 },
    ],
    [0.05, 0.045],
    6 + detail * 2,
    FRONT,
  );
  parts.push(cloth(neck, skin, 0.1));
  return parts;
}

function torso(look: CharacterLook, detail: Detail): BufferGeometry[] {
  const top = look.top.style;
  const skin = hex(look.skin.color);
  const shirt = hex(look.top.color);
  const pants = hex(look.bottoms.color);
  const controls: Section[] = [
    { x: 0, y: 0.76, z: 0, rx: 0.13, ry: 0.084 },
    { x: 0, y: 0.81, z: 0, rx: 0.145, ry: 0.094 },
    { x: 0, y: 0.92, z: 0, rx: 0.138, ry: 0.09 },
    { x: 0, y: 1.06, z: 0.004, rx: 0.152, ry: 0.097 },
    { x: 0, y: 1.17, z: 0.006, rx: 0.172, ry: 0.1 },
    { x: 0, y: 1.245, z: 0, rx: 0.155, ry: 0.085 },
    { x: 0, y: 1.29, z: 0, rx: 0.06, ry: 0.05 },
  ];
  const body = sweep(smoothSections(controls, 3 + detail * 2), 8 + detail * 4, FRONT);
  // A tank top shows the shoulders; other tops cover them up to the collar.
  const collar = top === "tank" ? 1.22 : 1.275;
  cA.setHex(shirt);
  cB.setHex(shirt).multiplyScalar(0.9);
  const parts: BufferGeometry[] = [
    paintVertices(body, (p, out) => {
      if (p.y < WAIST) out.setHex(pants);
      else if (p.y > collar || (top === "tank" && Math.abs(p.x) > 0.095 && p.y > 1.14))
        out.setHex(skin);
      else out.lerpColors(cB, cA, (p.y - WAIST) / (collar - WAIST));
    }),
  ];
  if (top === "hoodie") {
    // The hood, rolled down behind the neck.
    const points: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i <= 8; i++) {
      const angle = Math.PI * 0.32 + (i / 8) * Math.PI * 1.36;
      points.push({ x: Math.sin(angle) * 0.09, y: 1.28, z: Math.cos(angle) * 0.08 - 0.014 });
    }
    const radii = points.map((_, i) => 0.02 + 0.02 * Math.sin((i / 8) * Math.PI));
    parts.push(cloth(tube(points, radii, 6 + detail * 2), shirt, 0.15));
    // And a front pocket.
    const pocket = ball(0.07, 0);
    pocket.scale(1.1, 0.42, 0.25);
    pocket.translate(0, 0.99, 0.072);
    parts.push(cloth(pocket, shirt, 0.18));
  }
  if (look.bottoms.style === "skirt") {
    const skirt = lathe(
      [
        [0.001, SHORTS_END + 0.02],
        [0.2, SHORTS_END + 0.02],
        [0.205, SHORTS_END + 0.05],
        [0.15, 0.84],
        [0.128, WAIST + 0.02],
      ],
      10 + detail * 4,
    );
    skirt.scale(1, 1, 0.75);
    parts.push(cloth(skirt, pants, 0.14));
  }
  return parts;
}

/** One side's arm and leg parts (`side` 1 is the character's left, +x). */
function limbs(
  look: CharacterLook,
  detail: Detail,
  side: 1 | -1,
): { arm: BufferGeometry[]; leg: BufferGeometry[] } {
  const skin = hex(look.skin.color);
  const shirt = hex(look.top.color);
  const pants = hex(look.bottoms.color);
  const shoes = hex(look.shoes.color);
  const radial = 6 + detail * 2;
  const top = look.top.style;
  const bottoms = look.bottoms.style;
  const boots = look.shoes.style === "boots";
  const armParts: BufferGeometry[] = [];
  const legParts: BufferGeometry[] = [];
  const armPath = [
    { x: side * 0.17, y: 1.215, z: 0 },
    { x: side * 0.198, y: 1.13, z: -0.006 },
    { x: side * 0.212, y: 1.01, z: 0 },
    { x: side * 0.222, y: 0.91, z: 0.014 },
    { x: side * 0.228, y: 0.83, z: 0.022 },
  ];
  const armRadii = [
    top === "tee" ? 0.036 : 0.05,
    top === "tee" ? 0.045 : 0.05,
    0.044,
    0.041,
    0.037,
  ];
  const covered = top === "longSleeve" || top === "hoodie";
  armParts.push(byHeight(limb(armPath, armRadii, radial), () => (covered ? shirt : skin)));
  // A rounded shoulder, so the arm stays joined to the body when it lifts.
  const shoulder = ball(top === "tank" ? 0.053 : 0.056, detail > 1 ? 1 : 0);
  shoulder.translate(side * 0.168, 1.2, 0);
  armParts.push(byHeight(shoulder, () => (top === "tank" ? skin : shirt)));
  if (top === "tee") {
    // A short sleeve of its own, a little wider than the arm, with a clean edge.
    const sleeve = limb(
      [
        { x: side * 0.17, y: 1.21, z: 0 },
        { x: side * 0.187, y: 1.16, z: -0.004 },
        { x: side * 0.202, y: SLEEVE_END, z: -0.004 },
      ],
      [0.053, 0.057, 0.055],
      radial,
    );
    armParts.push(cloth(sleeve, shirt, 0.08));
  }
  const hand = ball(0.043, detail > 1 ? 1 : 0);
  hand.scale(0.78, 1.08, 0.92);
  hand.translate(side * 0.231, 0.785, 0.026);
  armParts.push(cloth(hand, skin, 0.06));

  const x = side * 0.07;
  const leg = limb(
    [
      { x, y: 0.84, z: 0 },
      { x: x * 1.02, y: 0.66, z: 0.004 },
      { x: x * 1.03, y: 0.46, z: 0.012 },
      { x: x * 1.03, y: 0.26, z: 0.002 },
      { x: x * 1.03, y: 0.08, z: -0.01 },
    ],
    [0.074, 0.068, 0.057, 0.05, 0.044],
    radial,
  );
  const cuff = bottoms === "pants" ? 0.06 : bottoms === "shorts" ? SHORTS_END : 2;
  const bootTop = boots ? 0.24 : 0;
  legParts.push(byHeight(leg, (p) => (p.y < bootTop ? shoes : p.y > cuff ? pants : skin)));
  // Rounded shoes, with a pale sole on sneakers.
  const shoe = ball(0.058, detail > 0 ? 1 : 0);
  shoe.scale(0.95, 0.72, 1.7);
  shoe.translate(x * 1.05, 0.04, 0.032);
  const sole = boots ? shoes : palette.clothWhite;
  cA.setHex(shoes);
  legParts.push(paintVertices(shoe, (p, out) => (p.y < 0.016 ? out.setHex(sole) : out.copy(cA))));
  return { arm: armParts, leg: legParts };
}

/** Builds the character for a look, with its skeleton. Fewer facets on low detail. */
export function buildCharacter(look: CharacterLook, detail: Detail): RigModel {
  const rig = new RigBuilder();
  const hips = rig.bone("hips", -1, 0, 0.84, 0);
  const spine = rig.bone("spine", hips, 0, 0.95, 0);
  const skull = rig.bone("head", spine, 0, 1.31, 0);
  const eyeBone = rig.bone("eyes", skull, 0, HEAD.y + 0.005, HEAD.z + HEAD_R * 0.86);

  const waist = chain("y", [
    { at: 0.88, bone: hips },
    { at: 1.02, bone: spine },
  ]);
  const neck = chain("y", [
    { at: 1.27, bone: spine },
    { at: 1.36, bone: skull },
  ]);
  for (const part of torso(look, detail)) rig.add(ready(part), waist);
  for (const part of [...head(look, detail), ...hair(look, detail)]) rig.add(ready(part), neck);

  for (const side of [1, -1] as const) {
    const name = side > 0 ? "L" : "R";
    const upperArm = rig.bone(`arm${name}`, spine, side * 0.168, 1.2, 0);
    const forearm = rig.bone(`fore${name}`, upperArm, side * 0.213, 1.0, 0);
    const thigh = rig.bone(`leg${name}`, hips, side * 0.07, 0.82, 0);
    const shin = rig.bone(`shin${name}`, thigh, side * 0.072, 0.46, 0.01);
    const elbow: Skin = chain("y", [
      { at: 1.05, bone: upperArm },
      { at: 0.95, bone: forearm },
    ]);
    const knee: Skin = chain("y", [
      { at: 0.52, bone: thigh },
      { at: 0.4, bone: shin },
    ]);
    const parts = limbs(look, detail, side);
    for (const part of parts.arm) rig.add(ready(part), elbow);
    for (const part of parts.leg) rig.add(ready(part), knee);

    const eye = beadEye(0.019, palette.irisBrown, detail);
    eye.scale(1, 1.15, 0.7);
    eye.translate(side * 0.044, HEAD.y + 0.005, HEAD.z + HEAD_R * 0.86);
    rig.add(ready(eye), eyeBone, true);
  }
  return rig.build();
}

/** A round stage for the character to stand on (rounded, toy-like). */
export function buildStage(detail: Detail): BufferGeometry {
  const sides = 20 + detail * 8;
  const top = new CylinderGeometry(0.52, 0.55, 0.06, sides, 1);
  top.translate(0, -0.03, 0);
  return cloth(ready(top), palette.cream, 0.2);
}

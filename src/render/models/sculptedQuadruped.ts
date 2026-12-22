import {
  BufferAttribute,
  CatmullRomCurve3,
  Color,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { Detail } from "../kit/paint.ts";
import { paintSolid, smoothstep } from "../kit/paint.ts";
import { RigBuilder, type RigModel } from "../kit/rig.ts";
import { Sculpt } from "../kit/sculpt.ts";
import { palette } from "../palette.ts";
import type { QuadrupedLook } from "./looks.ts";

/**
 * A dog or cat sculpted from blended shapes: ribcage, loin, rump, shoulders, thighs,
 * neck, skull, brows, muzzle, jaw, ears, legs, paws and tail melt into one seamless
 * body. Same skeleton (bone names) as the other quadrupeds, so the same
 * animator moves it. Faces +z, stands on y = 0, built in meters.
 */

/** Painted regions of the body. */
const BODY = 0;
const CHEST = 1;
const HEAD = 2;
const MUZZLE = 3;
const EAR = 4;
const LEG = 5;
const PAW = 6;
const TAIL = 7;
const INNER_EAR = 8;
const FACE = 9;
const BLUSH = 10;
const REGIONS = 11;

/** Grid cell size per detail level for a dog the Golden's size; smaller cells, more triangles. */
const CELL = [0.031, 0.025, 0.02] as const;

/** How much of the low-poly faceting shows in the shading (0 perfectly smooth, 1 fully faceted). */
const FACETS = 0.35;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function buildSculptedQuadruped(look: QuadrupedLook, detail: Detail): RigModel {
  const L = look.body.length;
  // A long coat makes the body rounder.
  const W = look.body.width + 0.4 * look.fluff;
  const H = look.body.height + 0.3 * look.fluff;
  const E = look.body.elevation;
  const chest = look.body.chest;
  const R = look.head.radius;
  const M = look.head.muzzle;
  const zF = L / 2;
  const zB = -L / 2;
  const legR = 0.9 * look.legs.radius;
  const cat = look.ears.shape === "cat";
  const fluff = look.fluff;
  /** A long-coated dog: fur clumps on the chest, legs, thighs and tail. */
  const feathered = !cat && fluff > 0.02 && look.tail.curl < 0.5;
  const scale = L / 0.64;
  const c = look.colors;

  const rig = new RigBuilder();
  // Blends are written for a dog the Golden's size; smaller animals blend over less.
  const sculpt = new Sculpt(scale);

  // Skeleton (the animator finds bones by these names).
  const root = rig.bone("root", -1, 0, E, 0);
  const hips = rig.bone("hips", root, 0, E, zB + 0.12 * L);
  const chestBone = rig.bone("chest", root, 0, E, zF - 0.22 * L);
  const neckBase = v(0, E + 0.55 * H, zF - 0.16 * L);
  const neck = rig.bone("neck", chestBone, neckBase.x, neckBase.y, neckBase.z);
  // The head sits high and forward on a thick neck.
  const head = cat
    ? v(0, E + H + 0.3 * R, zF + 0.05 * L + 0.35 * R)
    : v(0, E + 0.28 * L + 0.9 * H, zF + 0.12 * L);
  const headBone = rig.bone("head", neck, head.x, head.y, head.z);

  // Body: a deep ribcage, a loin that tucks up toward the rump, a rounded rump.
  const ribs = v(0, E + 0.05 * H, zF - 0.24 * L);
  // Ribcage: deep, with flatter sides and a straight underline to the elbows.
  sculpt.box(ribs, v(0.88 * W, 0.8 * chest * H, 0.3 * L), 0.7 * W, {
    bone: chestBone,
    region: BODY,
    blend: 0.03,
    rotation: [-0.08, 0, 0],
  });
  sculpt.capsule(
    v(0, E + 0.2 * H, zF - 0.45 * L),
    0.82 * W,
    v(0, E + 0.38 * H, zB + 0.3 * L),
    0.66 * W,
    {
      bone: chestBone,
      bone2: hips,
      region: BODY,
      blend: 0.05,
    },
  );
  // Rump: broad and a little square from behind.
  sculpt.box(v(0, E + 0.28 * H, zB + 0.16 * L), v(0.82 * W, 0.68 * H, 0.18 * L), 0.55 * W, {
    bone: hips,
    region: BODY,
    blend: 0.05,
    rotation: [0.15, 0, 0],
  });
  // Forechest (brisket), a little forward and low, in the lighter chest color.
  sculpt.ellipsoid(v(0, E - 0.02 * H, zF - 0.1 * L), v(0.58 * W, 0.66 * H, 0.13 * L), {
    bone: chestBone,
    region: CHEST,
    blend: 0.04,
  });

  // Neck: thick where it leaves the shoulders, flowing into the back of the skull.
  sculpt.capsule(
    v(0, E + 0.35 * H, zF - 0.26 * L),
    0.78 * W,
    v(0, head.y - 0.15 * R, head.z - 0.35 * R),
    0.66 * R,
    {
      bone: chestBone,
      bone2: headBone,
      region: BODY,
      blend: 0.05,
    },
  );
  // Throat: lighter fur under the neck.
  sculpt.capsule(
    v(0, E + 0.05 * H, zF - 0.04 * L),
    0.5 * W,
    v(0, head.y - 0.5 * R, head.z - 0.1 * R),
    0.42 * R,
    {
      bone: neck,
      bone2: headBone,
      region: CHEST,
      blend: 0.05,
    },
  );

  let muzzleStart: number;
  let muzzleLength: number;
  let muzzleFront: number;
  let muzzleTop: number;
  let mouthY: number;
  if (!cat) {
    // Dog head: a broad skull with a flat forehead, brows that make a clear
    // stop, a deep blunt muzzle (a rounded box: flat top and sides), cheeks,
    // soft lips at the sides and a closed lower jaw.
    sculpt.ellipsoid(head, v(0.8 * R, 0.72 * R, 0.85 * R), {
      bone: headBone,
      region: HEAD,
      blend: 0.02,
    });
    sculpt.box(
      v(0, head.y + 0.22 * R, head.z + 0.05 * R),
      v(0.62 * R, 0.4 * R, 0.7 * R),
      0.32 * R,
      {
        bone: headBone,
        region: HEAD,
        blend: 0.03,
      },
    );
    for (const s of [-1, 1]) {
      sculpt.ellipsoid(
        v(s * 0.33 * R, head.y + 0.3 * R, head.z + 0.55 * R),
        v(0.27 * R, 0.19 * R, 0.24 * R),
        {
          bone: headBone,
          region: HEAD,
          blend: 0.015,
        },
      );
      sculpt.ellipsoid(
        v(s * 0.42 * R, head.y - 0.3 * R, head.z + 0.35 * R),
        v(0.3 * R, 0.34 * R, 0.4 * R),
        {
          bone: headBone,
          region: MUZZLE,
          blend: 0.025,
        },
      );
    }
    muzzleLength = 0.75 * M + 0.32 * R;
    muzzleStart = head.z + 0.42 * R;
    muzzleFront = muzzleStart + muzzleLength;
    muzzleTop = head.y - 0.06 * R;
    mouthY = head.y - 0.58 * R;
    sculpt.box(
      v(0, (muzzleTop + mouthY) / 2, muzzleStart + muzzleLength / 2),
      v(look.head.muzzleWidth * 0.63 * R, (muzzleTop - mouthY) / 2, muzzleLength / 2),
      0.26 * R,
      { bone: headBone, region: MUZZLE, blend: 0.03, rotation: [0.05, 0, 0] },
    );
    // Flews: the soft upper lips that hang at the sides and make the corners of the smile.
    for (const s of [-1, 1]) {
      sculpt.ellipsoid(
        v(s * 0.32 * R, mouthY - 0.02 * R, muzzleStart + 0.5 * muzzleLength),
        v(0.16 * R, 0.2 * R, 0.42 * muzzleLength),
        { bone: headBone, region: MUZZLE, blend: 0.02, rotation: [0.15, 0, 0] },
      );
    }
    sculpt.capsule(
      v(0, head.y - 0.5 * R, head.z + 0.2 * R),
      0.3 * R,
      v(0, mouthY - 0.1 * R, muzzleFront - 0.2 * R),
      0.17 * R,
      {
        bone: headBone,
        region: MUZZLE,
        blend: 0.012,
      },
    );
  } else {
    // Cat head: round, wide at the cheeks, with a short nose bridge, two
    // whisker pads and a small chin (a flat face when there's no muzzle).
    sculpt.ellipsoid(head, v(0.86 * R, 0.78 * R, 0.8 * R), {
      bone: headBone,
      region: HEAD,
      blend: 0.02,
    });
    for (const s of [-1, 1]) {
      sculpt.ellipsoid(
        v(s * 0.44 * R, head.y - 0.22 * R, head.z + 0.18 * R),
        v(0.46 * R, 0.42 * R, 0.46 * R),
        {
          bone: headBone,
          region: HEAD,
          blend: 0.03,
        },
      );
    }
    muzzleStart = head.z + 0.5 * R;
    muzzleFront = head.z + 0.8 * R + 0.5 * M;
    muzzleLength = muzzleFront - muzzleStart;
    muzzleTop = head.y - 0.12 * R;
    mouthY = head.y - 0.44 * R;
    if (M > 0.005) {
      sculpt.capsule(
        v(0, head.y - 0.02 * R, head.z + 0.55 * R),
        0.2 * R,
        v(0, head.y - 0.18 * R, muzzleFront - 0.16 * R),
        0.13 * R,
        {
          bone: headBone,
          region: MUZZLE,
          blend: 0.02,
        },
      );
    }
    for (const s of [-1, 1]) {
      sculpt.ellipsoid(
        v(s * 0.15 * R, head.y - 0.3 * R, muzzleFront - 0.2 * R),
        v(0.19 * R, 0.15 * R, 0.15 * R),
        {
          bone: headBone,
          region: MUZZLE,
          blend: 0.015,
        },
      );
    }
    sculpt.ellipsoid(
      v(0, head.y - 0.45 * R, muzzleFront - 0.28 * R),
      v(0.13 * R, 0.1 * R, 0.12 * R),
      {
        bone: headBone,
        region: MUZZLE,
        blend: 0.015,
      },
    );
  }

  // A long coat: a ruff of fur round the neck and chest.
  if (fluff > 0.02) {
    sculpt.ellipsoid(
      v(0, head.y - 0.85 * R, head.z - 0.5 * R),
      v(0.8 * R + 0.5 * fluff, 0.7 * R + 0.5 * fluff, 0.6 * R + 0.5 * fluff),
      {
        bone: neck,
        bone2: headBone,
        region: CHEST,
        blend: 0.04,
      },
    );
  }

  // Ears: soft drop ears that hang beside the cheeks, or pointed ears (prick
  // or cat) with their inner color painted on the front.
  const earSize = look.ears.size;
  for (const s of [-1, 1]) {
    if (look.ears.shape === "drop") {
      const base = v(s * 0.68 * R, head.y + 0.42 * R, head.z - 0.08 * R);
      const earBone = rig.bone(s < 0 ? "earL" : "earR", headBone, base.x, base.y, base.z);
      sculpt.ellipsoid(
        v(base.x + s * 0.28 * R, base.y - 0.5 * earSize, base.z + 0.06 * R),
        v(0.22 * R, 0.6 * earSize, 0.4 * earSize),
        { bone: earBone, region: EAR, blend: 0.015, rotation: [0.1, -s * 0.2, s * 0.16] },
      );
      continue;
    }
    const out = cat ? 0.5 : 0.3;
    const base = v(s * (cat ? 0.5 : 0.42) * R, head.y + (cat ? 0.5 : 0.55) * R, head.z - 0.08 * R);
    const tip = base.clone().add(v(s * out * earSize, earSize, -0.12 * earSize));
    const facing = v(s * (cat ? 0.35 : 0.2), 0.1, 1).normalize();
    const earBone = rig.bone(s < 0 ? "earL" : "earR", headBone, base.x, base.y, base.z);
    const rBase = (cat ? 0.55 : 0.46) * earSize;
    const rTip = (cat ? 0.1 : 0.07) * earSize;
    const flat = cat ? 0.4 : 0.5;
    sculpt.cone(base, rBase, tip, rTip, flat, facing, { bone: earBone, region: EAR, blend: 0.02 });
    // Inner ear: the front of the ear, a little inside its edge.
    sculpt.cone(
      base
        .clone()
        .addScaledVector(facing, 0.5 * rBase * flat)
        .addScaledVector(v(0, 1, 0), 0.12 * earSize),
      0.72 * rBase,
      tip
        .clone()
        .addScaledVector(facing, 0.5 * rTip * flat)
        .addScaledVector(tip.clone().sub(base), -0.12),
      0.6 * rTip,
      flat,
      facing,
      { bone: earBone, region: INNER_EAR, paint: true },
    );
  }

  // A soft blush on each cheek, below and behind the eyes.
  for (const side of [-1, 1]) {
    sculpt.ellipsoid(
      v(
        side * (cat ? 0.55 : 0.5) * R,
        head.y - (cat ? 0.22 : 0.18) * R,
        head.z + (cat ? 0.45 : 0.4) * R,
      ),
      v(0.24 * R, 0.17 * R, 0.24 * R),
      { bone: headBone, region: BLUSH, paint: true },
    );
  }

  // Markings with crisp edges: a face mask (a husky's white face, with spots over the eyes).
  if (c.face !== c.back && c.crisp > 0.5) {
    sculpt.ellipsoid(v(0, head.y - 0.42 * R, head.z + 0.42 * R), v(0.8 * R, 0.42 * R, 0.9 * R), {
      bone: headBone,
      region: FACE,
      paint: true,
    });
    for (const s of [-1, 1]) {
      sculpt.ellipsoid(
        v(s * 0.45 * R, head.y - 0.12 * R, head.z + 0.45 * R),
        v(0.32 * R, 0.24 * R, 0.4 * R),
        {
          bone: headBone,
          region: FACE,
          paint: true,
        },
      );
      sculpt.ellipsoid(
        v(s * 0.3 * R, head.y + 0.38 * R, head.z + 0.6 * R),
        v(0.12 * R, 0.08 * R, 0.14 * R),
        {
          bone: headBone,
          region: FACE,
          paint: true,
        },
      );
    }
  }

  // Legs: shoulder and thigh masses, sturdy legs with a clear elbow, wrist and
  // hock, and big paws with toes.
  const legs = [
    ["legFL", -1, true],
    ["legFR", 1, true],
    ["legBL", -1, false],
    ["legBR", 1, false],
  ] as const;
  const paw = (at: Vector3, bone: number) => {
    if (cat) {
      // Small round cat paws.
      sculpt.ellipsoid(
        v(at.x, 0.5 * legR, at.z + 0.2 * legR),
        v(0.9 * legR, 0.55 * legR, 1.05 * legR),
        {
          bone,
          region: PAW,
          blend: 0.012,
        },
      );
      return;
    }
    sculpt.box(v(at.x, 0.55 * legR, at.z), v(0.95 * legR, 0.55 * legR, 1.15 * legR), 0.54 * legR, {
      bone,
      region: PAW,
      blend: 0.012,
    });
    for (const toe of [-0.55, 0, 0.55]) {
      sculpt.ellipsoid(
        v(at.x + toe * legR, 0.42 * legR, at.z + 0.9 * legR),
        v(0.4 * legR, 0.42 * legR, 0.45 * legR),
        {
          bone,
          region: PAW,
          blend: 0.004,
        },
      );
    }
  };
  for (const [name, s, front] of legs) {
    const x = s * 0.55 * W;
    if (front) {
      const z = zF - 0.18 * L;
      const top = v(x, E + 0.1 * H, z);
      const elbow = v(x * 0.97, E - 0.95 * H, z - 0.05 * L);
      const wrist = v(x * 0.94, 0.22 * E, z - 0.01 * L);
      const foot = v(x * 0.94, 0.6 * legR, z + 0.035 * L);
      const upper = rig.bone(name, chestBone, top.x, top.y, top.z);
      const lower = rig.bone(`${name}2`, upper, wrist.x, wrist.y, wrist.z);
      // Shoulder blade, sloping back.
      sculpt.ellipsoid(v(x * 0.9, E + 0.0 * H, z - 0.04 * L), v(0.38 * W, 1.0 * H, 0.12 * L), {
        bone: chestBone,
        region: BODY,
        blend: 0.035,
        rotation: [-0.4, 0, 0],
      });
      sculpt.capsule(top, 1.4 * legR, elbow, 1.0 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.035,
      });
      if (feathered) {
        // Feathering down the back of the front leg.
        sculpt.cone(
          v(elbow.x, elbow.y - 0.1 * H, elbow.z - 0.5 * legR),
          1.2 * legR,
          v(elbow.x, elbow.y - 0.8 * H, elbow.z - 2.6 * legR),
          0.45 * legR,
          0.65,
          v(1, 0, 0),
          { bone: upper, region: LEG, blend: 0.01 },
        );
      }
      // Point of the elbow, behind.
      sculpt.ellipsoid(
        v(elbow.x, elbow.y + 0.2 * legR, elbow.z - 0.55 * legR),
        v(0.7, 0.85, 0.7).multiplyScalar(legR),
        {
          bone: upper,
          region: LEG,
          blend: 0.015,
        },
      );
      sculpt.capsule(elbow, 0.95 * legR, wrist, 0.74 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.015,
      });
      sculpt.ellipsoid(wrist, v(0.82, 0.85, 0.8).multiplyScalar(legR), {
        bone: lower,
        region: LEG,
        blend: 0.01,
      });
      sculpt.capsule(wrist, 0.74 * legR, foot, 0.72 * legR, {
        bone: lower,
        region: LEG,
        blend: 0.012,
      });
      paw(v(foot.x, 0, foot.z + 0.25 * legR), lower);
    } else {
      const z = zB + 0.13 * L;
      const hip = v(x, E + 0.05 * H, z);
      const knee = v(x * 1.02, E - 0.9 * H, z + 0.11 * L);
      const hock = v(x * 0.95, 0.3 * E, z - 0.09 * L);
      const foot = v(x * 0.95, 0.6 * legR, z - 0.05 * L);
      const upper = rig.bone(name, hips, hip.x, hip.y, hip.z);
      const lower = rig.bone(`${name}2`, upper, hock.x, hock.y, hock.z);
      // Thigh: a big muscle that blends into the rump.
      sculpt.ellipsoid(v(x * 0.95, E - 0.12 * H, z + 0.03 * L), v(0.45 * W, 0.95 * H, 0.17 * L), {
        bone: upper,
        region: BODY,
        blend: 0.04,
        rotation: [0.3, 0, 0],
      });
      sculpt.capsule(hip, 1.4 * legR, knee, 1.05 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.035,
      });
      sculpt.capsule(knee, 1.0 * legR, hock, 0.72 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.015,
      });
      if (feathered) {
        // Britches: fur hanging from the back of the thigh.
        sculpt.cone(
          v(x * 0.95, E - 0.35 * H, z - 0.1 * L),
          0.36 * W,
          v(x * 0.95, E - 1.2 * H, z - 0.2 * L),
          0.1 * W,
          0.65,
          v(1, 0, 0),
          { bone: upper, region: BODY, blend: 0.012 },
        );
      }
      // Point of the hock, behind.
      sculpt.ellipsoid(
        v(hock.x, hock.y + 0.25 * legR, hock.z - 0.45 * legR),
        v(0.6, 0.8, 0.6).multiplyScalar(legR),
        {
          bone: lower,
          region: LEG,
          blend: 0.012,
        },
      );
      sculpt.capsule(hock, 0.72 * legR, foot, 0.7 * legR, {
        bone: lower,
        region: LEG,
        blend: 0.012,
      });
      paw(v(foot.x, 0, foot.z + 0.25 * legR), lower);
    }
  }

  // Tail: set on at the top of the rump, carried out and gently down, feathered.
  const t = look.tail.length;
  const curl = look.tail.curl;
  // Carried out and down (curl 0), or up in a sickle over the back (a husky, curl 1).
  const hanging = [
    v(0, E + 0.7 * H, zB + 0.04 * L),
    v(0, E + 0.5 * H, zB - 0.3 * t),
    v(0, E + 0.1 * H, zB - 0.58 * t),
    v(0, E - 0.4 * H, zB - 0.8 * t),
  ];
  const curled = [
    v(0, E + 0.75 * H, zB + 0.04 * L),
    v(0, E + H + 0.3 * t, zB - 0.12 * t),
    v(0.05 * t, E + H + 0.42 * t, zB + 0.2 * t),
    v(0.12 * t, E + H + 0.2 * t, zB + 0.42 * t),
  ];
  const tailPath = hanging.map((p, i) => p.clone().lerp(curled[i] as Vector3, curl ** 1.5));
  const tr = look.tail.radius;
  const plume = look.tail.plume;
  const tailRadii = [tr, 0.9 * tr + 0.45 * plume, 0.7 * tr + 0.4 * plume, 0.3 * tr + 0.1 * plume];
  const tailBones: number[] = [];
  for (let i = 0; i < 3; i++) {
    const p = tailPath[i] as Vector3;
    tailBones.push(
      rig.bone(`tail${i}`, i === 0 ? hips : (tailBones[i - 1] as number), p.x, p.y, p.z),
    );
  }
  for (let i = 0; i < 3; i++) {
    sculpt.capsule(
      tailPath[i] as Vector3,
      tailRadii[i] as number,
      tailPath[i + 1] as Vector3,
      tailRadii[i + 1] as number,
      {
        bone: tailBones[i] as number,
        bone2: tailBones[Math.min(2, i + 1)] as number,
        region: TAIL,
        blend: i === 0 ? 0.03 : 0.01,
      },
    );
  }

  // Fur clumps on long coats: a full chest, and soft pointed tufts that hang
  // from the back of the front legs, the thighs and under the tail, and stand out
  // from a long-haired cat's cheeks. Each is a flattened cone, blended in a
  // little so it reads as a clump of fur, not a separate part.
  if (feathered) {
    // A soft, full bib of fur on the chest.
    sculpt.ellipsoid(v(0, E - 0.35 * H, zF - 0.04 * L), v(0.5 * W, 0.55 * H, 0.1 * L), {
      bone: chestBone,
      region: CHEST,
      blend: 0.03,
    });
    if (curl < 0.5 && plume > 0.03) {
      for (const t of [0.25, 0.5, 0.75, 1.0]) {
        const k = Math.min(2, Math.floor(t * 3));
        const base = (tailPath[k] as Vector3).clone().lerp(tailPath[k + 1] as Vector3, t * 3 - k);
        const tip = base.clone().add(v(0, -2.2 * plume, -1.0 * plume));
        sculpt.cone(base, 0.8 * plume, tip, 0.08 * plume, 0.6, v(1, 0, 0), {
          bone: tailBones[k] as number,
          region: TAIL,
          blend: 0.008,
        });
      }
    }
  }
  if (cat && fluff > 0.03) {
    for (const side of [-1, 1]) {
      sculpt.cone(
        v(side * 0.7 * R, head.y - 0.35 * R, head.z + 0.05 * R),
        0.3 * R,
        v(side * 1.2 * R, head.y - 0.62 * R, head.z - 0.1 * R),
        0.04 * R,
        0.5,
        v(0, 0, 1),
        { bone: headBone, region: HEAD, blend: 0.01 },
      );
    }
  }

  // Mesh the blended surface.
  // Cells follow the animal's overall size (length and girth), so every breed gets about the same count.
  const cellScale = (scale + (W + H) / 0.305) / 2;
  const geometry = sculpt.mesh((CELL[detail] ?? CELL[1]) * cellScale, FACETS);

  // A shaggy coat: on long-haired breeds, the body, chest, neck and tail are
  // pushed out in overlapping rows of clumps that hang downward (each row
  // thickest at its lower edge, like shingles), offset from row to row.
  /** How far out each vertex sits in its clump of fur (0 at the roots, 1 at the tips), for shading. */
  const clumps = new Float32Array(geometry.getAttribute("position").count).fill(1);
  if (fluff > 0.015) {
    const shag = new Float64Array(REGIONS);
    const row = 0.045 * scale;
    const amount = 0.6 * Math.min(fluff, 0.022);
    const pos = geometry.getAttribute("position");
    const nor = geometry.getAttribute("normal");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      shag.fill(0);
      sculpt.influences(
        x,
        y,
        z,
        0.008 * scale,
        () => {},
        (region, w) => {
          shag[region] = (shag[region] as number) + w;
        },
      );
      let total = 0;
      for (const w of shag) total += w;
      const body = (shag[BODY] as number) / (total || 1);
      const chestShare = (shag[CHEST] as number) / (total || 1);
      const tailShare = (shag[TAIL] as number) / (total || 1);
      const furry = body + chestShare + tailShare;
      if (furry < 0.05) continue;
      // Longer, bigger clumps on the chest ruff and the tail; shorter along the
      // top of the back, longer again down the flanks.
      const ny = nor.getY(i);
      const length =
        (body * (1.15 - 0.45 * smoothstep(0.4, 0.9, ny)) + chestShare * 1.5 + tailShare * 1.3) /
        furry;
      const size = row * (1 + (0.35 * (chestShare + tailShare)) / furry);
      // Rows run round the body; neighbouring columns are offset by half a row.
      const column = Math.floor((z + 0.5 * Math.abs(x)) / (1.3 * size));
      const shifted = -y / size + 0.5 * (column & 1) + 0.15 * Math.sin(z * 90);
      const clump = ((shifted % 1) + 1) % 1;
      // Each clump a little different: a steady hash of its row and column.
      const cellHash = Math.sin(column * 12.9898 + Math.floor(shifted) * 78.233) * 43758.5453;
      const vary = 0.6 + 0.6 * (cellHash - Math.floor(cellHash));
      // Not underneath the belly, so the dog still stands clean.
      const facing = Math.max(0, 0.4 + ny);
      const push = amount * furry * length * vary * Math.min(1, facing) * clump ** 1.5;
      clumps[i] = 1 - furry * Math.min(1, facing) * (1 - clump);
      pos.setXYZ(i, x + nor.getX(i) * push, y + nor.getY(i) * push, z + nor.getZ(i) * push);
    }
    geometry.computeVertexNormals();
  }

  // Paint: each region's color, blended where regions meet, with soft occlusion in the creases.
  const back = new Color(palette[c.back]);
  const light = new Color(palette[c.belly]);
  const faceColor = new Color(palette[c.face]);
  const legColor = new Color(palette[c.legs]);
  const tailTip = new Color(palette[c.tailTip ?? c.back]);
  const innerEar = new Color(palette[c.innerEar]);
  const blush = new Color(palette.blush);
  const regionColors = Array.from({ length: REGIONS }, () => new Color());
  const weights = new Float64Array(REGIONS);
  const mixed = new Color();
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const colors = new Float32Array(position.count * 3);
  const bodyBottom = E - chest * H;
  const bodyTop = E + H;
  const soft = 0.22 * (1 - c.crisp) + 0.03;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    weights.fill(0);
    sculpt.influences(
      x,
      y,
      z,
      0.008 * scale,
      () => {},
      (region, w) => {
        weights[region] = (weights[region] as number) + w;
      },
    );
    // Coat: lighter underneath, a touch richer along the top of the back.
    const up = (y - bodyBottom) / (bodyTop - bodyBottom);
    const coat = regionColors[BODY] as Color;
    coat.lerpColors(light, back, smoothstep(c.bellyLine - soft, c.bellyLine + soft, up));
    coat.multiplyScalar(1 - 0.07 * smoothstep(0.75, 1.05, up));
    (regionColors[CHEST] as Color).lerpColors(back, light, 0.75);
    (regionColors[HEAD] as Color).lerpColors(back, faceColor, c.crisp > 0.5 ? 0 : 0.45);
    (regionColors[INNER_EAR] as Color).copy(innerEar);
    (regionColors[FACE] as Color).copy(faceColor);
    // Blush: the cheek's own color warmed toward pink, kept soft.
    (regionColors[BLUSH] as Color)
      .copy(c.crisp > 0.5 ? faceColor : (regionColors[HEAD] as Color))
      .lerp(blush, 0.32);
    (regionColors[MUZZLE] as Color).lerpColors(back, c.face === c.back ? light : faceColor, 0.6);
    (regionColors[EAR] as Color).copy(back).multiplyScalar(0.86);
    (regionColors[LEG] as Color).lerpColors(legColor, coat, smoothstep(0.45 * E, 0.95 * E, y));
    (regionColors[PAW] as Color).lerpColors(legColor, light, 0.35);
    const along = Math.min(1, Math.max(0, (zB - z) / t));
    (regionColors[TAIL] as Color).lerpColors(back, tailTip, smoothstep(0.4, 1, along) * 0.8);
    mixed.setRGB(0, 0, 0);
    let total = 0;
    for (let r = 0; r < REGIONS; r++) {
      const w = weights[r] as number;
      if (w <= 0) continue;
      mixed.r += (regionColors[r] as Color).r * w;
      mixed.g += (regionColors[r] as Color).g * w;
      mixed.b += (regionColors[r] as Color).b * w;
      total += w;
    }
    mixed.multiplyScalar(1 / (total || 1));
    const ao = sculpt.occlusion(
      x,
      y,
      z,
      normal.getX(i),
      normal.getY(i),
      normal.getZ(i),
      0.06 * scale,
    );
    // Contact darkening near the ground, and a little in creases.
    const ground = 1 - 0.25 * (1 - smoothstep(0, 0.12 * E, y));
    // Fur clumps: a little deeper toward the roots, brighter at the tips.
    const tips = 0.85 + 0.15 * (clumps[i] as number);
    mixed.multiplyScalar((1 - 0.32 * ao) * ground * tips);
    colors[i * 3] = mixed.r;
    colors[i * 3 + 1] = mixed.g;
    colors[i * 3 + 2] = mixed.b;
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));

  // Skin: every vertex follows the bones of the shapes it's made of (the two strongest).
  const boneWeights = new Float64Array(rig.bones.length);
  rig.add(geometry, (x, y, z) => {
    boneWeights.fill(0);
    sculpt.influences(
      x,
      y,
      z,
      0.02 * scale,
      (bone, w) => {
        boneWeights[bone] = (boneWeights[bone] as number) + w;
      },
      () => {},
    );
    let a = 0;
    let b = 0;
    for (let i = 1; i < boneWeights.length; i++) {
      if ((boneWeights[i] as number) > (boneWeights[a] as number)) a = i;
    }
    if (a === 0) b = 1;
    for (let i = 0; i < boneWeights.length; i++) {
      if (i !== a && (boneWeights[i] as number) > (boneWeights[b] as number)) b = i;
    }
    const wa = boneWeights[a] as number;
    const wb = boneWeights[b] as number;
    return [a, b, wa / (wa + wb || 1)];
  });

  // Eyes: plain glossy black beads set into the face under the brows, a little to the sides.
  const eyeRadius = (cat ? 0.16 : 0.158) * R;
  const eyeY = head.y + (cat ? 0.08 : 0.13) * R;
  const eyes = rig.bone("eyes", headBone, 0, eyeY, head.z + 0.5 * R);
  const segments = 8 + detail * 4;
  for (const s of [-1, 1]) {
    const direction = v(-s * (cat ? 0.25 : 0.32), 0.05, -1).normalize();
    const target = v(s * (cat ? 0.36 : 0.33) * R, eyeY, head.z + 0.6 * R);
    const hit = sculpt.hit(target.clone().addScaledVector(direction, -0.5), direction, 1);
    const at = (hit ?? target).addScaledVector(direction, 0.35 * eyeRadius);
    const eye = new SphereGeometry(eyeRadius, segments, Math.max(6, segments - 2));
    eye.deleteAttribute("uv");
    eye.scale(1, cat ? 1 : 0.9, 0.75);
    eye.translate(at.x, at.y, at.z);
    rig.add(paintSolid(eye, palette.eyeBlack), eyes, true);
  }

  // Nose: a big glossy button on the end of the muzzle.
  const noseFrom = v(0, muzzleTop - 0.14 * R, muzzleFront + 0.5);
  const noseHit = sculpt.hit(noseFrom, v(0, 0, -1), 1) ?? v(0, muzzleTop, muzzleFront);
  const nose = new SphereGeometry((cat ? 0.11 : 0.2) * R, segments, Math.max(6, segments - 2));
  nose.deleteAttribute("uv");
  nose.scale(cat ? 1.3 : 1.2, cat ? 0.75 : 0.85, 0.8);
  nose.translate(noseHit.x, noseHit.y - 0.02 * R, noseHit.z - 0.06 * R);
  rig.add(paintSolid(nose, palette[c.nose]), headBone, true);

  // Smile: a thin dark line laid along the lips, from the corners of the mouth up to the front
  // (a cat's is small: a line down from the nose that parts into two curves).
  const smileRadius = (cat ? 0.022 : 0.028) * R;
  const tubeSides = 4 + detail * 2;
  for (const side of cat ? [] : [-1, 1]) {
    const points: Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const f = i / 6;
      // Corners sit back and turn up a little; the line runs forward along the lip to the middle.
      const x = side * (0.33 - 0.31 * f ** 1.5) * R;
      const y = mouthY + (0.05 * (1 - f) ** 2 - 0.04 * f) * R;
      const z = muzzleStart + (0.2 + 0.78 * f) * muzzleLength;
      const inward = v(-side * (1 - f), 0, -f).normalize();
      const from = v(x, y, z).addScaledVector(inward, -0.3);
      const at = sculpt.hit(from, inward, 0.6) ?? v(x, y, z);
      points.push(at.addScaledVector(inward, 0.4 * smileRadius));
    }
    const smile = new TubeGeometry(
      new CatmullRomCurve3(points),
      10 + detail * 4,
      smileRadius,
      tubeSides,
    );
    smile.deleteAttribute("uv");
    rig.add(paintSolid(smile, palette.mouth), headBone);
  }

  if (cat) {
    for (const side of [-1, 1]) {
      const points: Vector3[] = [];
      for (let i = 0; i <= 5; i++) {
        const f = i / 5;
        const x = side * (0.02 + 0.2 * f) * R;
        const y = noseHit.y - (0.12 + 0.12 * Math.sin(f * Math.PI) - 0.02 * f) * R;
        const from = v(x, y, muzzleFront + 0.3);
        const at = sculpt.hit(from, v(0, 0, -1), 0.6) ?? v(x, y, muzzleFront);
        points.push(at.addScaledVector(v(0, 0, -1), 0.4 * smileRadius));
      }
      const top = points[0] as Vector3;
      points.unshift(v(0, noseHit.y - 0.08 * R, top.z));
      const line = new TubeGeometry(
        new CatmullRomCurve3(points),
        8 + detail * 4,
        smileRadius,
        tubeSides,
      );
      line.deleteAttribute("uv");
      rig.add(paintSolid(line, palette.mouth), headBone);
    }
    return rig.build();
  }

  // Tongue: a soft pink tip peeking out under the front of the muzzle, as a happy dog pants.
  const tongue = new SphereGeometry(1, segments, Math.max(6, segments - 2));
  tongue.deleteAttribute("uv");
  tongue.scale(0.17 * R, 0.05 * R, 0.24 * R);
  tongue.rotateX(0.75);
  tongue.translate(0, mouthY - 0.1 * R, muzzleFront - 0.12 * R);
  rig.add(paintSolid(tongue, palette.tongue), headBone);

  return rig.build();
}

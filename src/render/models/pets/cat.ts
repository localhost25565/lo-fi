import { Box3, CatmullRomCurve3, type Vector3 } from "three";
import { dyedSolid } from "../../kit/dye.ts";
import { type Detail, smoothstep } from "../../kit/paint.ts";
import { RigBuilder, type RigModel } from "../../kit/rig.ts";
import { type Field, Sculpt } from "../../kit/sculpt.ts";
import { tube } from "../../kit/sweep.ts";
import type { QuadrupedLook } from "../looks.ts";
import {
  type Marking,
  PLAIN,
  SIDES,
  type Zone,
  addBody,
  addEye,
  addNose,
  area,
  inked,
  paintedMesh,
  paw,
  pointedEar,
  roundMax,
  trail,
  v,
} from "./pet.ts";
import { wearables } from "./wear.ts";

/**
 * A cat: a level back on slim legs, a round head that narrows to a small chin,
 * colored eyes, broad upright ears and a long tail held out behind. A long
 * coat turns the body, neck and tail into big smooth puffs of fur. Written
 * once at a cat's size; a breed's numbers stretch it. Faces +z, stands on
 * y = 0, meters. Bone names are the ones models/quadruped.ts moves.
 */

const CELL = [0.0105, 0.0078, 0.006] as const;

export function buildCat(look: QuadrupedLook, detail: Detail): RigModel {
  const { body } = look;
  // Written for a body 0.27 long, 0.066 to each side and 0.2 high at its middle.
  const sx = body.width / 0.066;
  const sy = body.elevation / 0.2;
  const sz = body.length / 0.27;
  const s = (sx + sy + sz) / 3;
  const p = (x: number, y: number, z: number) => v(x * sx, y * sy, z * sz);
  /** Long coats: 0 for short fur, 1 for a big puff. */
  const fur = Math.min(1, look.fluff / 0.03);
  const grow = 0.022 * fur;
  const size = (x: number, y: number, z: number) =>
    v((x + grow) * sx, (y + grow) * sy, (z + grow) * sz);

  const rig = new RigBuilder();
  const root = rig.bone("root", -1, 0, body.elevation, 0);
  const bone = (name: string, parent: number, at: Vector3) =>
    rig.bone(name, parent, at.x, at.y, at.z);
  const hips = bone("hips", root, p(0, 0.21, -0.09));
  const chest = bone("chest", root, p(0, 0.205, 0.06));
  const neck = bone("neck", chest, p(0, 0.235, 0.095));
  const skull = p(0, 0.335, 0.15);
  const head = bone("head", neck, skull);
  const R = look.head.radius;
  /** A point on the head, in head sizes from its middle. */
  const h = (x: number, y: number, z: number) => v(x * R, skull.y + y * R, skull.z + z * R);
  /** A marking drawn on the head, given in head sizes (x from the middle line). */
  const onFace =
    (field: Field): Field =>
    (x, y, z) =>
      R * field(Math.abs(x) / R, (y - skull.y) / R, (z - skull.z) / R);

  const cat = new Sculpt(s);
  cat.ellipsoid(p(0, 0.205, 0.062), size(0.061, 0.07, 0.092), {
    bone: chest,
    region: 0,
    blend: 0,
  });
  cat.capsule(p(0, 0.214, 0.03), (0.055 + grow) * s, p(0, 0.219, -0.08), (0.051 + grow) * s, {
    bone: chest,
    bone2: hips,
    region: 0,
    blend: 0.03,
  });
  cat.ellipsoid(p(0, 0.214, -0.098), size(0.055, 0.061, 0.064), {
    bone: hips,
    region: 0,
    blend: 0.025,
  });
  cat.curve(
    p(0, 0.215, 0.08),
    p(0, 0.285, 0.108),
    h(0, -0.2, -0.2),
    (t) => (0.058 + 0.5 * grow) * s * (1 - t) + 0.66 * R * t,
    0,
    1,
    { bone: chest, bone2: head, region: 0, blend: 0.025 },
  );
  if (fur > 0.4) {
    // A long coat: a great ruff round the neck and down the chest.
    cat.ellipsoid(p(0, 0.262, 0.105), v(1.34 * R, 1.3 * R, 1.1 * R), {
      bone: neck,
      region: 0,
      blend: 0.022,
    });
    cat.ellipsoid(p(0, 0.2, 0.118), v(1.0 * R, 1.05 * R, 0.85 * R), {
      bone: chest,
      region: 0,
      blend: 0.025,
    });
  }

  // The head: round above, narrowing to two small whisker pads and a chin.
  const onHead = { bone: head, region: 0 };
  const flat = look.head.muzzle < 0.005;
  const front = flat ? 0.68 : 0.78;
  cat.ellipsoid(h(0, 0.05, 0), v(0.92 * R, 0.8 * R, 0.84 * R), { ...onHead, blend: 0.012 });
  for (const side of SIDES) {
    cat.ellipsoid(
      h(side * (0.36 + 0.08 * fur), -0.22, 0.2),
      v((0.48 + 0.1 * fur) * R, (0.4 + 0.06 * fur) * R, 0.52 * R),
      { ...onHead, blend: 0.016 },
    );
    cat.ellipsoid(h(side * 0.13, -0.34, front), v(0.2 * R, 0.16 * R, 0.19 * R), {
      ...onHead,
      blend: 0.012,
    });
  }
  cat.curve(
    h(0, 0.12, 0.62),
    h(0, 0.0, 0.8),
    h(0, flat ? -0.12 : -0.2, front + 0.06),
    (t) => (0.22 - 0.08 * t) * R,
    0,
    1,
    { ...onHead, blend: 0.016 },
  );
  cat.ellipsoid(h(0, -0.52, front - 0.12), v(0.2 * R, 0.15 * R, 0.19 * R), {
    ...onHead,
    blend: 0.014,
  });

  // Legs.
  const thick = look.legs.radius / 0.028;
  const feet: Vector3[] = [];
  for (const side of SIDES) {
    const L = side < 0 ? "L" : "R";
    const leg = (isFront: boolean, top: Vector3, ankle: Vector3, foot: Vector3) => {
      const upper = bone(`leg${isFront ? "F" : "B"}${L}`, isFront ? chest : hips, top);
      const lower = bone(`leg${isFront ? "F" : "B"}${L}2`, upper, ankle);
      feet.push(foot);
      /** The lower leg and paw, once the leg above is there to join on to. */
      const end = () => {
        const r = 0.0155 * s * thick;
        cat.capsule(ankle, r, foot, r, { bone: lower, region: 0, blend: 0.003 });
        paw(cat, lower, foot, 0.0225 * s * thick, s);
      };
      return [upper, end] as const;
    };
    const shoulder = p(side * 0.036, 0.2, 0.088);
    const wrist = p(side * 0.037, 0.062, 0.088);
    const [upperFront, frontEnd] = leg(true, shoulder, wrist, p(side * 0.037, 0.017, 0.095));
    cat.ellipsoid(p(side * 0.034, 0.205, 0.08), v(0.028 * sx, 0.058 * sy, 0.04 * sz), {
      bone: chest,
      region: 0,
      blend: 0.022,
      rotation: [-0.25, 0, 0],
    });
    cat.curve(
      shoulder,
      p(side * 0.041, 0.135, 0.07),
      wrist,
      (t) => (0.028 + 0.3 * grow - (0.0185 + 0.3 * grow) * t + 0.006 * t * t) * s * thick,
      0,
      1,
      { bone: upperFront, region: 0, blend: 0.02 },
    );
    frontEnd();

    const hip = p(side * 0.034, 0.205, -0.095);
    const hock = p(side * 0.037, 0.074, -0.143);
    const [upperBack, backEnd] = leg(false, hip, hock, p(side * 0.037, 0.017, -0.132));
    cat.ellipsoid(
      p(side * 0.036, 0.18, -0.09),
      v((0.027 + 0.4 * grow) * sx, (0.058 + 0.3 * grow) * sy, (0.046 + 0.3 * grow) * sz),
      { bone: upperBack, region: 0, blend: 0.022, rotation: [0.25, 0, 0] },
    );
    cat.curve(
      p(side * 0.04, 0.17, -0.085),
      p(side * 0.044, 0.115, -0.058),
      hock,
      (t) => (0.034 - 0.0305 * t + 0.0118 * t * t) * s * thick,
      0,
      1,
      { bone: upperBack, region: 0, blend: 0.02 },
    );
    backEnd();
  }

  // The tail: held out behind with a soft bend, a plume on a long coat.
  const { length: T, radius: tr, plume } = look.tail;
  const base = p(0, 0.248, -0.146);
  const curve = new CatmullRomCurve3(
    (
      [
        [0, 0, 0],
        [0, 0.1, -0.3],
        [0.02, 0.13, -0.64],
        [0.05, 0.27, -0.96],
      ] as const
    ).map(([x, y, z]) => base.clone().add(v(x, y, z).multiplyScalar(T))),
  );
  const path = curve.getPoints(16);
  const tails: number[] = [];
  for (let i = 0; i < 3; i++)
    tails.push(bone(`tail${i}`, i === 0 ? hips : (tails[i - 1] as number), curve.getPoint(i / 3)));
  trail(
    cat,
    path,
    (t) => tr * (1 - 0.18 * t) + plume * Math.sin(Math.PI * Math.min(1, 0.05 + 0.88 * t)) ** 0.8,
    tails,
    0.016,
  );
  // Flat on the floor.
  cat.field((_x, y) => y, { ...PLAIN, carve: true, blend: 0.005 });

  // Every marking a cat can have, in the order they lie on the coat.
  const tip = path[12] as Vector3;
  const markings: Marking[] = [
    ["belly", (_x, y) => y - 0.165 * sy],
    ["socks", (_x, y) => y - 0.052 * sy],
    ["tailTip", (_x, _y, z) => z - tip.z],
    // From the chin down over the chest, rounded at the bottom.
    ["bib", area((a) => a.capsule(h(0, -0.62, 0.3), 0.8 * R, p(0, 0.215, 0.16), 0.05 * s, PLAIN))],
    // A colorpoint's dark face, from over the eyes to the chin (its ears are dark too).
    [
      "mask",
      onFace((x, y, z) =>
        Math.max(
          0.62 * (Math.hypot(x / 0.66, (y + 0.12) / (y > -0.12 ? 0.56 : 0.46)) - 1),
          0.1 - z,
        ),
      ),
    ],
    // Cheeks and muzzle, with a peak running up between the eyes.
    [
      "blaze",
      onFace((x, y, z) => {
        const cheeks = y + 0.2 - 0.06 * smoothstep(0.35, 0.8, x);
        const peak = roundMax(0.94 * (x - 0.05) - 0.34 * (0.5 - y), y - 0.6, 0.06);
        // Both together, the corner between them softly filled.
        const both = -roundMax(-cheeks, -peak, 0.14);
        const patch = roundMax(roundMax(both, -0.02 + 0.4 * y - z, 0.15), -0.6 - y, 0.05);
        // On the head only, not on a long coat's ruff behind the cheeks.
        return fur > 0.4 ? roundMax(patch, Math.hypot(x, z) - 1, 0.1) : patch;
      }),
    ],
  ];

  const finish = { coat: "back" as const, markings, reach: 0.033 * s };
  const cell = (CELL[detail] ?? CELL[1]) * s;
  const ankle = 0.04 * sy;
  const zones: Zone[] = [
    {
      // Above a slanted cut through the neck.
      inside: (x, y, z) =>
        Math.max(
          -0.8 * (y - skull.y + 0.95 * R) - 0.6 * (z - skull.z + 0.2 * R),
          Math.hypot(x - skull.x, y - skull.y, z - skull.z) - 2.2 * R,
        ),
      boxes: [new Box3(h(-1.5, -2.2, -1.5), h(1.5, 1.1, 1.5))],
      cell: cell * 0.6,
    },
    {
      inside: (_x, y) => y - ankle,
      boxes: feet.map(({ x, z }) => {
        const pad = 0.045 * s * thick;
        const mid = Math.min(pad, Math.abs(x));
        return new Box3(
          v(x < 0 ? x - pad : x - mid, -0.01, z - pad),
          v(x < 0 ? x + mid : x + pad, ankle + 0.01, z + 1.3 * pad),
        );
      }),
      cell: cell * 0.55,
    },
  ];
  addBody(rig, cat, zones, cell, 0.01 * s, finish);

  // Ears: broad upright triangles, pink inside.
  const e = look.ears.size;
  for (const side of SIDES) {
    const at = h(side * 0.52, 0.5, -0.04);
    const tip = at.clone().add(v(side * 0.26 * e, e, 0));
    const ear = pointedEar(at, tip, 0.66 * e, v(side * 0.5, 0.08, 1).normalize());
    const earBone = bone(`ear${side < 0 ? "L" : "R"}`, head, at);
    rig.add(
      paintedMesh(ear.shape, cell * 0.5, {
        ...finish,
        coat: ["back", "mask"],
        markings: ear.markings,
        body: cat,
      }),
      earBone,
    );
  }

  const onto = (x: number, y: number) => cat.hit(h(x, y, 4), v(0, 0, -1), 4 * R) ?? h(x, y, front);

  const eyeY = 0.02;
  const eyes = bone("eyes", head, h(0, eyeY, 0.6));
  for (const side of SIDES) {
    const out = v(side * 0.44, 0.04, 1).normalize();
    addEye(
      rig,
      eyes,
      onto(side * 0.42, eyeY).addScaledVector(out, -0.02 * R),
      out,
      0.18 * R,
      side,
      {
        pupil: look.eyes?.pupil ?? 0.52,
        slit: 0.62,
        height: 0.92,
        slant: 0.18,
      },
      detail,
    );
  }

  const noseY = flat ? -0.12 : -0.18;
  addNose(
    rig,
    head,
    onto(0, noseY).add(v(0, 0, -0.02 * R)),
    v(0.115 * R, 0.085 * R, 0.06 * R),
    1,
    detail,
  );

  // The mouth, a fine line down from the nose that parts into two small curves, and whiskers.
  for (const side of SIDES) {
    const points: Vector3[] = [onto(0, noseY - 0.09)];
    const steps = 8 + detail * 3;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      points.push(
        onto(side * 0.23 * f, noseY - 0.2 - 0.065 * Math.sin(Math.min(1, f * 1.15) * Math.PI)),
      );
    }
    const radii = points.map((_, i) => 0.013 * R * Math.min(1, 3 * (1 - i / points.length)));
    rig.add(inked(tube(points, radii, 6 + detail, v(0, 1, 0.2)), "lips"), head);

    for (const [y, rise] of [
      [-0.26, 0.1],
      [-0.33, -0.02],
      [-0.4, -0.13],
    ] as const) {
      const from = onto(side * 0.24, y);
      const hair = [0, 0.33, 0.67, 1].map((t) =>
        from
          .clone()
          .add(v(side * 0.72 * t, rise * t - 0.06 * t * t, -0.3 * t * t).multiplyScalar(R)),
      );
      const thin = hair.map((_, i) => 0.0075 * R * (1 - 0.28 * i));
      rig.add(dyedSolid(tube(hair, thin, 5, v(0, 1, 0)), { always: "whisker" }), head);
    }
  }

  const wear = wearables({
    body: cat,
    skin: cat.skin(rig.bones.length, 0.01 * s, [chest, neck, head]),
    // On a long coat, round the ruff: low at the chest, high behind the head.
    collar: p(0, 0.272 + 0.008 * fur, 0.107 - 0.007 * fur),
    bandana: p(0, 0.262 + 0.004 * fur, 0.101 - 0.007 * fur),
    up: p(0, 0.1, 0.04 + 0.04 * fur).normalize(),
    fit: 1 - 0.38 * fur,
    drop: 1.1,
    detail,
  });
  return { ...rig.build(), wear };
}

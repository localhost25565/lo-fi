import { Box3, CatmullRomCurve3, type Vector3 } from "three";
import { dyedSolid } from "../../kit/dye.ts";
import { type Detail, smoothstep } from "../../kit/paint.ts";
import { RigBuilder, type RigModel } from "../../kit/rig.ts";
import { type Field, Sculpt } from "../../kit/sculpt.ts";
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
  paintedMesh,
  paw,
  pointedEar,
  roundMax,
  strip,
  trail,
  v,
} from "./pet.ts";
import { wearables } from "./wear.ts";

/**
 * A dog: deep chest, level back, tucked-up waist, strong thighs and straight
 * front legs, a broad skull with a blunt muzzle, an easy open smile, and
 * folded or pointed ears. Written once at a big dog's size; a breed's numbers
 * stretch it. Faces +z, stands on y = 0, meters. Bone names are the ones
 * models/quadruped.ts moves.
 */

const CELL = [0.022, 0.0165, 0.0125] as const;

export function buildDog(look: QuadrupedLook, detail: Detail): RigModel {
  const { body } = look;
  // Written for a body 0.64 long, 0.13 to each side and 0.5 high at its middle.
  const sx = body.width / 0.13;
  const sy = body.elevation / 0.5;
  const sz = body.length / 0.64;
  const s = (sx + sy + sz) / 3;
  const p = (x: number, y: number, z: number) => v(x * sx, y * sy, z * sz);
  const size = p;
  /** Long coats: how much rounder the body is. */
  const fur = look.fluff / 0.026;

  const rig = new RigBuilder();
  const root = rig.bone("root", -1, 0, body.elevation, 0);
  const bone = (name: string, parent: number, at: Vector3) =>
    rig.bone(name, parent, at.x, at.y, at.z);
  const hips = bone("hips", root, p(0, 0.53, -0.2));
  const chest = bone("chest", root, p(0, 0.5, 0.14));
  const neck = bone("neck", chest, p(0, 0.6, 0.2));
  const skull = p(0, 0.83, 0.315);
  const head = bone("head", neck, skull);
  const R = look.head.radius;
  /** A point on the head, in head sizes from its middle. */
  const h = (x: number, y: number, z: number) => v(x * R, skull.y + y * R, skull.z + z * R);
  /** A marking drawn on the head, given in head sizes (x from the middle line). */
  const onFace =
    (field: Field): Field =>
    (x, y, z) =>
      R * field(Math.abs(x) / R, (y - skull.y) / R, (z - skull.z) / R);

  const dog = new Sculpt(s);
  // The trunk.
  dog.ellipsoid(p(0, 0.492, 0.115), size(0.121 + 0.006 * fur, 0.166, 0.205), {
    bone: chest,
    region: 0,
    blend: 0,
    rotation: [-0.08, 0, 0],
  });
  dog.capsule(p(0, 0.545, 0.04), 0.106 * s, p(0, 0.556, -0.2), (0.088 + 0.008 * fur) * s, {
    bone: chest,
    bone2: hips,
    region: 0,
    blend: 0.07,
  });
  dog.ellipsoid(p(0, 0.548, -0.225), size(0.105, 0.106, 0.118), {
    bone: hips,
    region: 0,
    blend: 0.05,
  });
  dog.ellipsoid(p(0, 0.475, 0.25), size(0.082 + 0.008 * fur, 0.125, 0.082 + 0.01 * fur), {
    bone: chest,
    region: 0,
    blend: 0.06,
  });
  // The neck rises out of the shoulders into the back of the skull.
  dog.curve(
    p(0, 0.55, 0.15),
    p(0, 0.69, 0.245),
    h(0, -0.24, -0.26),
    (t) => (0.138 + 0.01 * fur) * s * (1 - t) + (0.8 + 0.06 * fur) * R * t,
    0,
    1,
    { bone: chest, bone2: head, region: 0, blend: 0.05 },
  );

  // The head: a broad flat-topped skull with cheeks and brows, and a blunt muzzle over a lower jaw.
  const onHead = { bone: head, region: 0 };
  /** Where the muzzle's end curves over, and how wide it is. */
  const M = 0.68 + (0.68 * look.head.muzzle) / R;
  const mw = look.head.muzzleWidth / 0.7;
  dog.ellipsoid(h(0, 0.08, -0.05), v(0.82 * R, 0.76 * R, 0.86 * R), { ...onHead, blend: 0.03 });
  dog.box(h(0, 0.36, -0.02), v(0.56 * R, 0.3 * R, 0.56 * R), 0.28 * R, { ...onHead, blend: 0.03 });
  for (const side of SIDES) {
    dog.ellipsoid(h(side * 0.36, -0.22, 0.16), v(0.42 * R, 0.44 * R, 0.52 * R), {
      ...onHead,
      blend: 0.03,
    });
    dog.ellipsoid(h(side * 0.33, 0.34, 0.5), v(0.27 * R, 0.16 * R, 0.24 * R), {
      ...onHead,
      blend: 0.022,
    });
  }
  dog.curve(
    h(0, -0.1, 0.5),
    h(0, -0.17, 0.95),
    h(0, -0.27, M),
    (t) => (0.44 - 0.11 * t) * R * mw,
    0,
    1,
    { ...onHead, blend: 0.03 },
  );
  dog.box(h(0, -0.36, 0.3 + M / 2), v(0.33 * mw * R, 0.2 * R, 0.42 * M * R), 0.18 * R, {
    ...onHead,
    blend: 0.02,
  });
  // Jaw.
  dog.curve(
    h(0, -0.58, 0.3),
    h(0, -0.66, 0.8),
    h(0, -0.66, M - 0.04),
    (t) => (0.3 - 0.09 * t) * R,
    0,
    1,
    { ...onHead, blend: 0.02 },
  );

  // Legs. The upper part of each follows its shoulder or hip, the lower its wrist or hock.
  const thick = look.legs.radius / 0.046;
  const feet: Vector3[] = [];
  for (const side of SIDES) {
    const L = side < 0 ? "L" : "R";
    const leg = (front: boolean, top: Vector3, ankle: Vector3, foot: Vector3) => {
      const upper = bone(`leg${front ? "F" : "B"}${L}`, front ? chest : hips, top);
      const lower = bone(`leg${front ? "F" : "B"}${L}2`, upper, ankle);
      feet.push(foot);
      /** The lower leg and paw, once the leg above is there to join on to. */
      const end = () => {
        const r = 0.0345 * s * thick;
        dog.capsule(ankle, r, foot, r * 0.98, { bone: lower, region: 0, blend: 0.006 });
        paw(dog, lower, foot, 0.052 * s * thick, s);
      };
      return [upper, end] as const;
    };
    const shoulder = p(side * 0.08, 0.47, 0.165);
    const wrist = p(side * 0.08, 0.15, 0.155);
    const [front, frontEnd] = leg(true, shoulder, wrist, p(side * 0.08, 0.036, 0.172));
    dog.ellipsoid(p(side * 0.074, 0.49, 0.15), size(0.052, 0.14, 0.085), {
      bone: chest,
      region: 0,
      blend: 0.05,
      rotation: [-0.3, 0, 0],
    });
    dog.curve(
      shoulder,
      p(side * 0.092, 0.32, 0.115),
      wrist,
      (t) => (0.074 - 0.062 * t + 0.0215 * t * t) * s * thick,
      0,
      1,
      { bone: front, region: 0, blend: 0.045 },
    );
    frontEnd();

    const hip = p(side * 0.074, 0.52, -0.21);
    const knee = p(side * 0.094, 0.345, -0.135);
    const hock = p(side * 0.08, 0.17, -0.284);
    const [back, backEnd] = leg(false, hip, hock, p(side * 0.08, 0.036, -0.27));
    dog.ellipsoid(p(side * 0.074, 0.445, -0.2), size(0.058, 0.15, 0.115), {
      bone: back,
      region: 0,
      blend: 0.05,
      rotation: [0.28, 0, 0],
    });
    dog.curve(
      knee.clone().lerp(hip, 0.5),
      p(side * 0.098, 0.29, -0.16),
      hock,
      (t) => (0.07 - 0.052 * t + 0.0165 * t * t) * s * thick,
      0,
      1,
      { bone: back, region: 0, blend: 0.045 },
    );
    backEnd();
    // Feathers: longer fur behind the thighs.
    if (fur > 0.4)
      dog.ellipsoid(p(side * 0.07, 0.42, -0.285), size(0.034, 0.095, 0.045), {
        bone: back,
        region: 0,
        blend: 0.05,
        rotation: [0.25, 0, 0],
      });
  }

  // The tail: a plume carried out behind, or curled up over the back.
  const { curl, length: T, radius: tr, plume } = look.tail;
  const base = p(0, 0.615, -0.31);
  const behind = [
    [0, 0, 0],
    [0, 0.02, -0.28],
    [0, -0.1, -0.6],
    [0, -0.34, -0.9],
  ] as const;
  const over = [
    [0, 0, 0],
    [0, 0.42, -0.2],
    [0.04, 0.68, 0.12],
    [0.1, 0.48, 0.46],
  ] as const;
  const curve = new CatmullRomCurve3(
    (curl > 0.6 ? over : behind).map(([x, y, z]) => base.clone().add(v(x, y, z).multiplyScalar(T))),
  );
  const path = curve.getPoints(16);
  const tails: number[] = [];
  for (let i = 0; i < 3; i++)
    tails.push(bone(`tail${i}`, i === 0 ? hips : (tails[i - 1] as number), curve.getPoint(i / 3)));
  trail(
    dog,
    path,
    (t) =>
      tr * (1 - 0.6 * t) +
      plume * 0.62 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.82)) ** 0.8 * (1 - 0.3 * t),
    tails,
    0.03,
  );

  // The smile: a slit from the corners of the mouth, opening toward the front.
  const corner = 0.56;
  const open = (z: number) => 0.1 * smoothstep(corner, M + 0.1, z);
  const lip = (z: number) => -0.42 - 0.15 * smoothstep(corner, corner + 0.45, z);
  const smile = (border: number, from: number): Field =>
    onFace((_x, y, z) => Math.max(Math.abs(y - lip(z) + open(z)) - open(z) - border, from - z));
  dog.field(smile(0, corner + 0.2), { ...PLAIN, carve: true, blend: 0.004 });
  // Flat on the floor.
  dog.field((_x, y) => y, { ...PLAIN, carve: true, blend: 0.012 });

  // Every marking a dog can have, in the order they lie on the coat.
  const throat = p(0, 0.7, 0.262);
  const breast = p(0, 0.47, 0.185);
  const along = throat.clone().sub(breast).normalize();
  const markings: Marking[] = [
    // The whole underside, the legs, and up the front of the neck.
    [
      "belly",
      (_x, y, z) =>
        Math.max(
          -roundMax(
            (0.46 + 0.02 * Math.cos((z / sz) * 9)) * sy - y,
            (z - breast.z) * along.y - (y - breast.y) * along.z,
            0.08 * s,
          ),
          // The face has its own markings.
          y - skull.y + 0.6 * R,
        ),
    ],
    ["socks", (_x, y) => y - 0.165 * sy],
    ["bib", area((a) => a.ellipsoid(p(0, 0.485, 0.37), size(0.074, 0.15, 0.14), PLAIN))],
    ["tailTip", past(path, 0.72)],
    // A husky's face: light cheeks and muzzle, a dark forehead that runs down the nose, and a spot over each eye.
    [
      "mask",
      onFace((x, y, z) => {
        const edge = -0.16 + 0.2 * smoothstep(0.1, 0.24, x) - 0.12 * smoothstep(0.62, 0.9, x);
        // Down the neck, its edge runs into the chest's.
        const behind = -0.02 + 0.5 * y + 0.125 * Math.max(0, -0.3 - y) - z;
        const cheeks = roundMax(roundMax(y - edge, behind, 0.2), -1.05 - y, 0.05);
        const brow = Math.hypot((x - 0.36) / 1.35, y - 0.44 + 0.3 * (x - 0.36)) - 0.115;
        return Math.min(cheeks, Math.max(brow, 0.2 - z));
      }),
    ],
    [
      "brows",
      onFace((x, y, z) =>
        Math.max(Math.hypot((x - 0.38) / 1.5, y - 0.39 + 0.35 * (x - 0.38)) - 0.1, 0.2 - z),
      ),
    ],
    // The muzzle and the lips, running up in a stripe between the eyes.
    [
      "blaze",
      onFace((x, y, z) => {
        const down = 0.52 - y;
        const width = 0.1 + 0.17 * down + 0.48 * down * Math.abs(down);
        return roundMax(
          roundMax(x - width, y - 0.52, 0.12),
          0.46 + 0.9 * Math.max(0, -0.46 - y) - z,
          0.1,
        );
      }),
    ],
    ["lips", smile(0.034, corner)],
  ];

  const finish = { coat: "back" as const, markings, reach: 0.07 * s };
  const cell = (CELL[detail] ?? CELL[1]) * s;
  const ankle = 0.1 * sy;
  const zones: Zone[] = [
    {
      // Above a slanted cut through the neck.
      inside: (x, y, z) =>
        Math.max(
          -0.8 * (y - skull.y + 0.9 * R) - 0.6 * (z - skull.z + 0.2 * R),
          Math.hypot(x - skull.x, y - skull.y, z - skull.z) - 2.6 * R,
        ),
      boxes: [new Box3(h(-1.1, -2, -1.3), h(1.1, 1.1, M + 0.6))],
      cell: cell * 0.55,
    },
    {
      inside: (_x, y) => y - ankle,
      boxes: feet.map(({ x, z }) => {
        const pad = 0.1 * s * thick;
        return new Box3(v(x - pad, -0.02, z - pad), v(x + pad, ankle + 0.02, z + 1.3 * pad));
      }),
      cell: cell * 0.55,
    },
  ];
  addBody(rig, dog, zones, cell, 0.022 * s, finish);

  // Ears.
  const e = look.ears.size;
  for (const side of SIDES) {
    if (look.ears.shape === "drop") {
      // Folded: out of the top corner of the skull, over, and down beside the cheek.
      const at = h(side * 0.6, 0.56, -0.1);
      const fold = new CatmullRomCurve3(
        (
          [
            [-0.16, -0.12, -0.02],
            [0.06, 0.1, -0.02],
            [0.3, 0.06, 0.0],
            [0.46, -0.24, 0.05],
            [0.56, -0.62, 0.13],
            [0.66, -0.92, 0.2],
          ] as const
        ).map(([x, y, z]) => at.clone().add(v(side * x * e, y * e, z * e))),
      ).getPoints(28);
      const ear = new Sculpt();
      ear.field(
        strip(
          fold,
          v(side * 0.12, 0, 1).normalize(),
          (t) =>
            e *
            (0.2 + 0.2 * smoothstep(0.1, 0.55, t)) *
            Math.sqrt(Math.max(0, 1 - smoothstep(0.55, 1.05, t) ** 2)),
          (t) => e * (0.09 - 0.015 * t),
        ),
        PLAIN,
        { center: at.clone().add(v(side * 0.25 * e, -0.35 * e, 0.05 * e)), reach: 0.95 * e },
      );
      const earBone = bone(`ear${side < 0 ? "L" : "R"}`, head, at);
      rig.add(paintedMesh(ear, cell * 0.36, { ...finish, markings: [], body: dog }), earBone);
    } else {
      const at = h(side * 0.46, 0.58, -0.12);
      const tip = at.clone().add(v(side * 0.16 * e, e, -0.02 * e));
      const facing = v(side * 0.3, 0.05, 1).normalize();
      const ear = pointedEar(at, tip, 0.48 * e, facing);
      const earBone = bone(`ear${side < 0 ? "L" : "R"}`, head, at);
      rig.add(
        paintedMesh(ear.shape, cell * 0.5, { ...finish, markings: ear.markings, body: dog }),
        earBone,
      );
    }
  }

  // Eyes, set under the brows and looking a little to the sides.
  const eyeY = 0.12;
  const eyes = bone("eyes", head, h(0, eyeY, 0.6));
  for (const side of SIDES) {
    const out = v(side * 0.42, 0.06, 1).normalize();
    const at = dog.hit(h(side * 0.4, eyeY, 4), v(0, 0, -1), 4 * R) ?? h(side * 0.4, eyeY, 0.7);
    addEye(
      rig,
      eyes,
      at,
      out,
      0.145 * R,
      side,
      { pupil: look.eyes?.pupil ?? 0.62, slit: 1, height: 0.92, slant: 0.1 },
      detail,
    );
  }

  // Nose on the end of the muzzle.
  const noseAt = dog.hit(h(0, -0.12, 4), v(0, 0, -1), 4 * R) ?? h(0, -0.12, M);
  addNose(rig, head, noseAt, v(0.23 * R, 0.19 * R, 0.15 * R), 0.2, detail);

  // A tongue lying in the open mouth.
  const tongue = new Sculpt();
  const inside = lip(M) - 2 * open(M);
  tongue.ellipsoid(h(0, inside + 0.05, M - 0.24), v(0.2 * R, 0.085 * R, 0.38 * R), {
    ...PLAIN,
    rotation: [-0.04, 0, 0],
  });
  rig.add(dyedSolid(tongue.mesh(cell * 0.45), { always: "tongue" }), head);

  const wear = wearables({
    body: dog,
    skin: dog.skin(rig.bones.length, 0.022 * s, [chest, neck, head]),
    collar: p(0, 0.69, 0.232),
    bandana: p(0, 0.655, 0.212),
    up: p(0, 0.25, 0.115).normalize(),
    fit: 1,
    drop: 1.2,
    detail,
  });
  return { ...rig.build(), wear };
}

/** The end of a tail, from `from` (0 at its root, 1 at its tip) on. */
function past(path: readonly Vector3[], from: number): Field {
  const last = path.length - 1;
  return (x, y, z) => {
    let nearest = Infinity;
    let along = 0;
    for (let i = 0; i < last; i++) {
      const a = path[i] as Vector3;
      const b = path[i + 1] as Vector3;
      const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz),
        ),
      );
      const d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t);
      if (d < nearest) {
        nearest = d;
        along = (i + t) / last;
      }
    }
    // Only on the tail itself, not on the back it curls over.
    return Math.max(from - along, nearest - 0.12);
  };
}

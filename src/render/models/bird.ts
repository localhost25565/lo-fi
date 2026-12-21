import { type Bone, Color, Vector3 } from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, blink, boneMap } from "../animation/animator.ts";
import { type Detail, paintSolid, paintVertices, smoothstep } from "../kit/paint.ts";
import { ball, beadEye, cone, flatPart } from "../kit/parts.ts";
import { RigBuilder, type RigModel } from "../kit/rig.ts";
import { type Section, smoothSections, sweep, tube } from "../kit/sweep.ts";
import { palette } from "../palette.ts";
import type { BirdLook, Look } from "./looks.ts";

/**
 * Budgies and cockatiels: a perching bird, upright, facing +z, feet on y = 0
 * (the top of a perch). Built in meters from the breed's look numbers.
 */

/** How far the body leans back from upright toward its tail (radians from level). */
const TILT = 1.1;

function asBird(look: Look): BirdLook {
  if (look.model !== "bird") throw new Error("bird model needs a bird look");
  return look;
}

function layout(look: BirdLook) {
  const L = look.body.length;
  const r = look.body.radius;
  const hr = look.head.radius;
  const legs = 0.22 * L;
  const axis = new Vector3(0, Math.sin(TILT), Math.cos(TILT));
  const center = new Vector3(0, legs + 0.75 * r, -0.12 * L);
  const at = (u: number) => center.clone().addScaledVector(axis, u);
  // The head sits down into the shoulders: birds have short-looking necks under their feathers.
  const head = at(0.46 * L).add(new Vector3(0, 0.3 * hr, 0.22 * hr));
  return { L, r, hr, legs, axis, center, at, head };
}

export function buildModel(anyLook: Look, detail: Detail): RigModel {
  const look = asBird(anyLook);
  const { L, r, hr, legs, center, at, head } = layout(look);
  const c = look.colors;
  const radial = 8 + detail * 3;
  const rig = new RigBuilder();
  const color = (name: keyof typeof palette) => new Color(palette[name]);
  const backColor = color(c.back);
  const bellyColor = color(c.belly);

  const root = rig.bone("root", -1, 0, 0, 0);
  const bodyBone = rig.bone("body", root, center.x, center.y, center.z);
  const neckPoint = at(0.45 * L);
  const headBone = rig.bone("head", bodyBone, neckPoint.x, neckPoint.y, neckPoint.z);
  const eyesBone = rig.bone("eyes", headBone, head.x, head.y + 0.12 * hr, head.z);

  // Body: a plump teardrop leaning back toward the tail.
  const profile: [number, number][] = [
    [-0.58, 0.2],
    [-0.32, 0.82],
    [-0.05, 1],
    [0.22, 0.92],
    [0.42, 0.66],
    [0.55, 0.35],
  ];
  const sections: Section[] = profile.map(([u, k]) => {
    const p = at(u * L);
    return { x: p.x, y: p.y, z: p.z, rx: k * r, ry: k * r * 1.02 };
  });
  const body = sweep(smoothSections(sections, 2 + detail), radial, new Vector3(0, 0, -1));
  paintVertices(body, (p, out) => {
    // Lighter on the breast (the side facing forward and down), deeper on the back.
    const front = (p.z - center.z) / r - (p.y - center.y) / (2 * r);
    out.lerpColors(backColor, bellyColor, smoothstep(-0.2, 0.6, front));
  });
  rig.add(body, bodyBone);

  // Head: face color in front, nape behind (with barring for budgies), cheek patches.
  const headGeometry = ball(hr, detail);
  const face = color(c.head);
  const nape = color(c.nape);
  const cheek = color(c.cheek);
  const bars = c.wingMarkStyle === "bars";
  paintVertices(headGeometry, (p, out) => {
    const front = p.z / hr + 0.25 * (p.y / hr);
    const behind = 1 - smoothstep(-0.35, 0.05, front);
    if (bars) {
      // Fine barring on the nape reads as a soft, darker wash at this size.
      const stripe = 0.35 + 0.2 * Math.sin((p.y / hr) * 14);
      out.lerpColors(face, nape, behind * stripe);
    } else {
      out.lerpColors(face, nape, behind);
    }
    const distance = Math.min(
      Math.hypot(p.x - 0.62 * hr, p.y + 0.2 * hr, p.z - 0.35 * hr),
      Math.hypot(p.x + 0.62 * hr, p.y + 0.2 * hr, p.z - 0.35 * hr),
    );
    if (distance < c.cheekSize * hr) out.copy(cheek);
  });
  headGeometry.translate(head.x, head.y, head.z);
  rig.add(headGeometry, headBone);

  // Beak (hooked, pointing a little down), and a budgie's cere above it.
  const beak = paintSolid(cone(look.beak.size * 0.5, look.beak.size, 6), palette[look.beak.color]);
  beak.rotateX(0.65);
  beak.translate(head.x, head.y - 0.22 * hr, head.z + 0.95 * hr);
  rig.add(beak, headBone);
  if (look.beak.cere) {
    const cere = paintSolid(ball(look.beak.size * 0.32, 0), palette[look.beak.cere]);
    cere.scale(1.3, 0.7, 0.8);
    cere.translate(head.x, head.y + 0.08 * hr, head.z + 0.88 * hr);
    rig.add(cere, headBone);
  }

  // Eyes on the sides of the head.
  for (const side of [-1, 1]) {
    const eye = beadEye(0.17 * hr, palette[c.iris], detail);
    eye.rotateY(side * 1.05);
    eye.translate(head.x + side * 0.66 * hr, head.y + 0.12 * hr, head.z + 0.32 * hr);
    rig.add(eye, eyesBone, true);
  }

  // Crest: a few long, curved feathers sweeping up and back.
  if (look.crest) {
    const crest = look.crest;
    for (let i = 0; i < 4; i++) {
      const spread = (i - 1.5) * 0.12 * hr;
      const points: Vector3[] = [];
      for (let k = 0; k <= 4; k++) {
        const t = k / 4;
        const lean = 0.3 + 1.1 * t + i * 0.08;
        points.push(
          new Vector3(
            head.x + spread,
            head.y + 0.75 * hr + Math.cos(lean) * crest.length * t * (1 - i * 0.12),
            head.z + 0.35 * hr - Math.sin(lean) * crest.length * t * 0.8,
          ),
        );
      }
      const feather = tube(
        points,
        [0.12, 0.1, 0.08, 0.05, 0.01].map((k) => k * hr),
        5,
        new Vector3(1, 0, 0),
      );
      rig.add(paintSolid(feather, palette[crest.color]), headBone);
    }
  }

  // Wings folded along the sides.
  const wl = look.wing.length;
  const ww = r * 1.5;
  const wingColor = color(c.wing);
  const mark = color(c.wingMark);
  for (const side of [-1, 1]) {
    const wing = flatPart(
      [
        [0, 0.35 * ww],
        [-0.35 * wl, 0.5 * ww],
        [-0.8 * wl, 0.18 * ww],
        [-wl, 0],
        [-0.75 * wl, -0.22 * ww],
        [-0.2 * wl, -0.45 * ww],
        [0, -0.2 * ww],
      ],
      0.07 * r,
    );
    paintVertices(wing, (p, out) => {
      const along = -p.x / wl;
      if (bars) {
        // Budgie barring: dark scallops across the wing, plain flight feathers at the tip.
        const stripe = Math.sin(along * 26) > 0.1 && along < 0.65 ? 1 : 0;
        out.lerpColors(wingColor, mark, stripe);
        if (along >= 0.65) out.copy(backColor).multiplyScalar(0.7);
      } else {
        // Cockatiel: a white patch on the shoulder.
        const patch = along > 0.12 && along < 0.55 && p.y < 0.1 * ww ? 1 : 0;
        out.lerpColors(wingColor, mark, patch);
      }
    });
    wing.rotateY(-Math.PI / 2);
    wing.rotateX(-TILT * 0.75);
    const shoulder = at(0.28 * L).add(new Vector3(side * 0.82 * r, 0, 0));
    wing.translate(shoulder.x, shoulder.y, shoulder.z);
    const wingBone = rig.bone(
      side < 0 ? "wingL" : "wingR",
      bodyBone,
      shoulder.x,
      shoulder.y,
      shoulder.z,
    );
    rig.add(wing, wingBone);
  }

  // Tail: long and tapered, pointing back and down.
  const tl = look.tail.length;
  const tw = look.tail.width;
  const tail = flatPart(
    [
      [-0.5 * tw, 0],
      [0.5 * tw, 0],
      [0.2 * tw, -tl],
      [0, -tl * 1.04],
      [-0.2 * tw, -tl],
    ],
    0.06 * r,
  );
  paintSolid(tail, palette[c.tail]);
  tail.rotateX(Math.PI / 2);
  tail.rotateX(-TILT * 0.85);
  const tailRoot = at(-0.5 * L);
  tail.translate(tailRoot.x, tailRoot.y, tailRoot.z);
  const tailBone = rig.bone("tail", bodyBone, tailRoot.x, tailRoot.y, tailRoot.z);
  rig.add(tail, tailBone);

  // Legs and toes gripping the perch.
  const legColor = palette[c.legs];
  for (const side of [-1, 1]) {
    const x = side * 0.32 * r;
    const leg = tube(
      [
        new Vector3(x, legs + 0.4 * r, center.z + 0.1 * r),
        new Vector3(x, 0.01, center.z + 0.15 * r),
      ],
      [0.1 * r, 0.07 * r],
      5,
      new Vector3(0, 0, 1),
    );
    rig.add(paintSolid(leg, legColor), root);
    for (const toe of [-1, 1]) {
      const foot = tube(
        [
          new Vector3(x, 0.01, center.z + 0.15 * r),
          new Vector3(x, 0.005, center.z + 0.15 * r + toe * 0.35 * r),
        ],
        [0.06 * r, 0.04 * r],
        4,
      );
      rig.add(paintSolid(foot, legColor), root);
    }
  }

  return rig.build();
}

class BirdAnimator implements Animator {
  #bone: (name: string) => Bone;
  #flap = 0;
  #sleep = 0;
  #eat = 0;
  #sick = 0;
  #dead = 0;
  #hop = 0;
  #rootY: number;

  constructor(bones: readonly Bone[]) {
    this.#bone = boneMap(bones);
    this.#rootY = this.#bone("root").position.y;
  }

  update(p: PoseInput): void {
    const { dt, time, seed } = p;
    const bone = this.#bone;
    const dead = p.state === "dead";
    const moving = p.action === "move" && p.speed > 0.02;
    // Off the floor and moving: flying. On the floor and moving: hopping.
    const flying = moving && p.height > 0.03;
    this.#flap = approach(this.#flap, flying ? 1 : 0, 10, dt);
    this.#hop = approach(this.#hop, moving && !flying ? 1 : 0, 10, dt);
    this.#sleep = approach(this.#sleep, p.action === "sleep" && !dead ? 1 : 0, 3, dt);
    this.#eat = approach(this.#eat, p.action === "eat" ? 1 : 0, 8, dt);
    this.#sick = approach(this.#sick, p.state === "sick" || p.state === "dying" ? 1 : 0, 1.5, dt);
    this.#dead = approach(this.#dead, dead ? 1 : 0, 1.2, dt);
    const alive = 1 - this.#dead;

    // Wings: fast flaps in flight, folded otherwise.
    const beat = Math.sin(time * 26 + seed) * 0.9 + 0.5;
    bone("wingL").rotation.z = -beat * this.#flap;
    bone("wingR").rotation.z = beat * this.#flap;

    // Body: leans forward in flight, fluffs up asleep or unwell, breathes.
    const body = bone("body");
    body.rotation.x = 0.6 * this.#flap;
    const fluff =
      1 + 0.1 * Math.max(this.#sleep, this.#sick) + Math.sin(time * 3 + seed) * 0.015 * alive;
    body.scale.setScalar(fluff);

    const root = bone("root");
    root.position.y = this.#rootY + Math.abs(Math.sin(time * 9 + seed)) * 0.012 * this.#hop;
    root.rotation.z = 1.45 * this.#dead;

    // Head: quick looks around, pecks to eat, tucked back asleep.
    const head = bone("head");
    const glance = Math.round(Math.sin(time * 0.8 + seed * 4) * 2) * 0.35;
    head.rotation.y = glance * (1 - this.#sleep) * (1 - this.#eat) * alive + 2.3 * this.#sleep;
    head.rotation.x =
      (0.7 + Math.sin(time * 14) * 0.25) * this.#eat + 0.4 * this.#sleep + 0.25 * this.#sick;

    // Tail bobs a little with each breath; droops when unwell.
    bone("tail").rotation.x = Math.sin(time * 3 + seed) * 0.05 * alive + 0.25 * this.#sick;

    const open =
      Math.min(blink(time, seed), 1 - 0.5 * this.#sick) *
      (1 - 0.92 * Math.max(this.#sleep, this.#dead));
    bone("eyes").scale.y = Math.max(0.08, open);
  }
}

export function createAnimator(bones: readonly Bone[], _look: Look, _breed: Breed): Animator {
  return new BirdAnimator(bones);
}

import {
  type Bone,
  BufferAttribute,
  type BufferGeometry,
  Color,
  SphereGeometry,
  Vector3,
} from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, blink, boneMap } from "../animation/animator.ts";
import { type Detail, paintSolid, smoothstep } from "../kit/paint.ts";
import { RigBuilder, type RigModel } from "../kit/rig.ts";
import { Sculpt } from "../kit/sculpt.ts";
import { tube } from "../kit/sweep.ts";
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

/** Grid cell per detail level, as a share of the body's radius. */
const CELL = [0.24, 0.18, 0.14] as const;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Paints a sculpted mesh: `color(point, regionWeights, out)`, then soft occlusion in the creases. */
function paintSculpt(
  geometry: BufferGeometry,
  sculpt: Sculpt,
  regions: number,
  soft: number,
  reach: number,
  color: (p: Vector3, weights: Float64Array, out: Color) => void,
): void {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const colors = new Float32Array(position.count * 3);
  const weights = new Float64Array(regions);
  const p = new Vector3();
  const out = new Color();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    weights.fill(0);
    sculpt.influences(
      p.x,
      p.y,
      p.z,
      soft,
      () => {},
      (region, w) => {
        weights[region] = (weights[region] as number) + w;
      },
    );
    let total = 0;
    for (const w of weights) total += w;
    for (let r = 0; r < regions; r++) weights[r] = (weights[r] as number) / (total || 1);
    color(p, weights, out);
    const ao = sculpt.occlusion(
      p.x,
      p.y,
      p.z,
      normal.getX(i),
      normal.getY(i),
      normal.getZ(i),
      reach,
    );
    out.multiplyScalar(1 - 0.3 * ao);
    colors[i * 3] = out.r;
    colors[i * 3 + 1] = out.g;
    colors[i * 3 + 2] = out.b;
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
}

export function buildModel(anyLook: Look, detail: Detail): RigModel {
  const look = asBird(anyLook);
  const { L, r, hr, legs, axis, center, at, head } = layout(look);
  const c = look.colors;
  const rig = new RigBuilder();
  const color = (name: keyof typeof palette) => new Color(palette[name]);
  const backColor = color(c.back);
  const bellyColor = color(c.belly);
  const cell = r * (CELL[detail] ?? 0.18);
  const scale = r / 0.023;

  const root = rig.bone("root", -1, 0, 0, 0);
  const bodyBone = rig.bone("body", root, center.x, center.y, center.z);
  const neckPoint = at(0.45 * L);
  const headBone = rig.bone("head", bodyBone, neckPoint.x, neckPoint.y, neckPoint.z);
  const eyesBone = rig.bone("eyes", headBone, head.x, head.y + 0.12 * hr, head.z);

  // Body and head as one soft, seamless shape: a plump body leaning back, a
  // round breast, the head sitting down into the shoulders, full cheeks.
  const BODY = 0;
  const HEAD = 1;
  const CHEEK = 2;
  const BEAK = 3;
  const CERE = 4;
  const CREST = 5;
  const REGIONS = 6;
  const sculpt = new Sculpt(scale);
  sculpt.capsule(at(-0.48 * L), 0.28 * r, at(0.02 * L), 0.92 * r, {
    bone: bodyBone,
    region: BODY,
    blend: 0.01,
  });
  sculpt.ellipsoid(at(0.12 * L).add(v(0, -0.05 * r, 0.25 * r)), v(0.95 * r, 1.0 * r, 0.9 * r), {
    bone: bodyBone,
    region: BODY,
    blend: 0.008,
  });
  sculpt.capsule(at(0.3 * L), 0.75 * r, head, 0.8 * hr, {
    bone: bodyBone,
    bone2: headBone,
    region: BODY,
    blend: 0.008,
  });
  sculpt.ellipsoid(head, v(0.98 * hr, 0.95 * hr, 1.0 * hr), {
    bone: headBone,
    region: HEAD,
    blend: 0.004,
  });
  for (const s of [-1, 1]) {
    sculpt.ellipsoid(
      head.clone().add(v(s * 0.38 * hr, -0.32 * hr, 0.3 * hr)),
      v(0.55 * hr, 0.5 * hr, 0.55 * hr),
      {
        bone: headBone,
        region: HEAD,
        blend: 0.004,
      },
    );
  }
  // Beak: short and hooked, pointing a little down; a budgie's cere above it.
  const bs = look.beak.size;
  const beakBase = head.clone().add(v(0, -0.12 * hr, 0.82 * hr));
  sculpt.cone(
    beakBase,
    0.5 * bs,
    beakBase.clone().add(v(0, -0.65 * bs, 0.55 * bs)),
    0.08 * bs,
    0.85,
    v(1, 0, 0),
    {
      bone: headBone,
      region: BEAK,
      blend: 0.002,
    },
  );
  // Markings: face and cheek patches, the beak's color, the cere.
  sculpt.ellipsoid(
    beakBase.clone().add(v(0, -0.3 * bs, 0.25 * bs)),
    v(0.55 * bs, 0.75 * bs, 0.7 * bs),
    {
      bone: headBone,
      region: BEAK,
      paint: true,
    },
  );
  if (look.beak.cere) {
    sculpt.ellipsoid(
      beakBase.clone().add(v(0, 0.35 * bs, -0.05 * bs)),
      v(0.5 * bs, 0.22 * bs, 0.35 * bs),
      {
        bone: headBone,
        region: CERE,
        paint: true,
      },
    );
  }
  for (const s of [-1, 1]) {
    sculpt.ellipsoid(
      head.clone().add(v(s * 0.72 * hr, -0.25 * hr, 0.3 * hr)),
      v(1, 1, 1).multiplyScalar(c.cheekSize * hr),
      {
        bone: headBone,
        region: CHEEK,
        paint: true,
      },
    );
  }
  // Crest: a few long feathers sweeping up and back from the forehead.
  if (look.crest) {
    const crest = look.crest;
    for (let i = 0; i < 3; i++) {
      const base = head.clone().add(v((i - 1) * 0.15 * hr, 0.7 * hr, 0.3 * hr));
      const angle = 0.35 + i * 0.12;
      const length = crest.length * (1 - Math.abs(i - 1) * 0.15);
      const tip = base
        .clone()
        .add(v((i - 1) * 0.1 * hr, Math.cos(angle) * length, -Math.sin(angle) * length));
      sculpt.cone(base, 0.22 * hr, tip, 0.04 * hr, 0.5, v(1, 0, 0), {
        bone: headBone,
        region: CREST,
        blend: 0.003,
      });
    }
  }
  const body = sculpt.mesh(cell, 0.3);
  const face = color(c.head);
  const nape = color(c.nape);
  const cheek = color(c.cheek);
  const beakColor = color(look.beak.color);
  const cereColor = look.beak.cere ? color(look.beak.cere) : beakColor;
  const crestColor = look.crest ? color(look.crest.color) : face;
  const bars = c.wingMarkStyle === "bars";
  const tint = new Color();
  paintSculpt(body, sculpt, REGIONS, 0.08 * r, 0.6 * r, (p, w, out) => {
    // Lighter on the breast (facing forward and down), deeper on the back.
    const front = (p.z - center.z) / r - (p.y - center.y) / (2 * r);
    out.lerpColors(backColor, bellyColor, smoothstep(-0.2, 0.6, front));
    // Head: the face color in front fading to the nape (barred on a budgie).
    const q = p.clone().sub(head);
    const faceSide = smoothstep(-0.45, 0.05, q.z / hr + 0.3 * (q.y / hr));
    const stripe = bars ? 0.45 + 0.3 * Math.sin((q.y / hr) * 14) : 1;
    tint.lerpColors(nape, face, faceSide).lerp(nape, bars ? (1 - faceSide) * (1 - stripe) : 0);
    out.lerp(tint, (w[HEAD] as number) + (w[CREST] as number) * 0);
    out.lerp(cheek, w[CHEEK] as number);
    out.lerp(crestColor, w[CREST] as number);
    out.lerp(cereColor, w[CERE] as number);
    out.lerp(beakColor, w[BEAK] as number);
  });
  // Blend the head's influence into the body near the neck, so the face color fades down the throat.
  const boneWeights = new Float64Array(8);
  rig.add(body, (x, y, z) => {
    boneWeights.fill(0);
    sculpt.influences(
      x,
      y,
      z,
      0.2 * r,
      (bone, w) => {
        boneWeights[bone] = (boneWeights[bone] as number) + w;
      },
      () => {},
    );
    const b = boneWeights[bodyBone] as number;
    const h = boneWeights[headBone] as number;
    return [bodyBone, headBone, b / (b + h || 1)];
  });

  // Eyes: plain glossy black beads on the sides of the head.
  for (const side of [-1, 1]) {
    const direction = v(-side, -0.05, -0.55).normalize();
    const target = head.clone().add(v(side * 0.6 * hr, 0.12 * hr, 0.35 * hr));
    const hit =
      sculpt.hit(target.clone().addScaledVector(direction, -0.1), direction, 0.2) ?? target;
    const radius = 0.17 * hr;
    hit.addScaledVector(direction, 0.4 * radius);
    const eye = new SphereGeometry(radius, 8 + detail * 4, 6 + detail * 3);
    eye.deleteAttribute("uv");
    eye.scale(0.8, 1, 1);
    eye.translate(hit.x, hit.y, hit.z);
    rig.add(paintSolid(eye, palette.eyeBlack), eyesBone, true);
  }

  // Wings folded along the sides: soft, slightly cupped, with barring (budgie)
  // or a white shoulder patch (cockatiel), and darker flight feathers at the tip.
  const wl = look.wing.length;
  const wingColor = color(c.wing);
  const mark = color(c.wingMark);
  const flight = backColor.clone().multiplyScalar(0.72);
  for (const side of [-1, 1]) {
    const shoulder = at(0.28 * L).add(v(side * 0.68 * r, 0, 0));
    const wingBone = rig.bone(
      side < 0 ? "wingL" : "wingR",
      bodyBone,
      shoulder.x,
      shoulder.y,
      shoulder.z,
    );
    // Folded wings sweep back along the body toward the tail, ending above the perch.
    const tipDirection = v(0, -0.62, -0.78).normalize();
    const tip = shoulder
      .clone()
      .addScaledVector(tipDirection, wl)
      .add(v(-side * 0.42 * r, 0, 0));
    const wing = new Sculpt(scale);
    // Coverts: the rounded front of the folded wing.
    const covert = shoulder.clone().lerp(tip, 0.62);
    wing.cone(shoulder, 0.5 * r, covert, 0.22 * r, 0.3, v(side, 0, 0), {
      bone: wingBone,
      region: 0,
      blend: 0.004,
    });
    // Flight feathers: long, slim and layered, each a little lower and
    // shorter, fanned back toward the tail past the coverts.
    for (let i = 0; i < 4; i++) {
      const base = shoulder
        .clone()
        .addScaledVector(tipDirection, (0.36 + 0.05 * i) * wl)
        .add(v(-side * 0.03 * r * i, -0.1 * r * i, 0));
      const end = shoulder
        .clone()
        .addScaledVector(tipDirection, (1.02 - 0.07 * i) * wl)
        .add(v(-side * (0.2 + 0.05 * i) * r, -0.16 * r * i, 0));
      wing.cone(base, 0.26 * r, end, 0.09 * r, 0.4, v(side, 0, 0), {
        bone: wingBone,
        region: 0,
        blend: 0.0012,
      });
    }
    wing.ellipsoid(
      shoulder.clone().addScaledVector(tipDirection, 0.2 * wl),
      v(0.22 * r, 0.55 * r, 0.6 * r),
      {
        bone: wingBone,
        region: 0,
        blend: 0.006,
      },
    );
    // A finer grid on the wings, so the barring reads as fine scallops.
    const geometry = wing.mesh(cell * (bars ? 0.5 : 0.8), 0.3);
    paintSculpt(geometry, wing, 1, 0.05 * r, 0.3 * r, (p, _w, out) => {
      const along = p.clone().sub(shoulder).dot(tipDirection) / wl;
      if (bars) {
        // Budgie barring: fine dark scallops across the wing.
        const stripe = smoothstep(
          0.2,
          0.6,
          Math.sin(along * 44 + Math.abs(p.x - shoulder.x) * 300),
        );
        out.lerpColors(wingColor, mark, stripe * 0.8);
      } else {
        const patch = along > 0.12 && along < 0.5 && p.y < shoulder.y - 0.1 * r ? 1 : 0;
        out.lerpColors(wingColor, mark, patch);
      }
      out.lerp(flight, smoothstep(0.55, 0.75, along));
    });
    rig.add(geometry, wingBone);
  }

  // Tail: long and tapered, pointing back and down, darker toward the tip.
  const tl = look.tail.length;
  const tw = look.tail.width;
  const tailRoot = at(-0.5 * L);
  const tailBone = rig.bone("tail", bodyBone, tailRoot.x, tailRoot.y, tailRoot.z);
  const tailDirection = axis
    .clone()
    .negate()
    .add(v(0, -0.25, 0))
    .normalize();
  const tailSculpt = new Sculpt(scale);
  // Three feathers fanned a little: the middle one longest.
  for (const spread of [-1, 0, 1]) {
    const end = tailRoot
      .clone()
      .addScaledVector(tailDirection, tl * (1 - 0.14 * Math.abs(spread)))
      .add(v(spread * 0.45 * tw, 0, 0));
    tailSculpt.cone(
      tailRoot.clone().add(v(spread * 0.15 * tw, 0, 0)),
      0.36 * tw,
      end,
      0.16 * tw,
      0.4,
      v(0, 1, 0),
      {
        bone: tailBone,
        region: 0,
        blend: 0.0015,
      },
    );
  }
  const tail = tailSculpt.mesh(cell * 0.8, 0.3);
  const tailColor = color(c.tail);
  paintSculpt(tail, tailSculpt, 1, 0.05 * r, 0.3 * r, (p, _w, out) => {
    const along = p.clone().sub(tailRoot).dot(tailDirection) / tl;
    out.copy(tailColor).multiplyScalar(1 - 0.25 * smoothstep(0.4, 1, along));
  });
  rig.add(tail, tailBone);

  // Legs and toes gripping the perch.
  const legColor = palette[c.legs];
  for (const side of [-1, 1]) {
    const x = side * 0.32 * r;
    const leg = tube(
      [v(x, legs + 0.4 * r, center.z + 0.1 * r), v(x, 0.01, center.z + 0.15 * r)],
      [0.1 * r, 0.07 * r],
      5,
      v(0, 0, 1),
    );
    rig.add(paintSolid(leg, legColor), root);
    for (const toe of [-1, 1]) {
      const foot = tube(
        [v(x, 0.01, center.z + 0.15 * r), v(x, 0.005, center.z + 0.15 * r + toe * 0.35 * r)],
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
  #mood = 1;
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
    this.#mood = approach(this.#mood, p.mood, 0.8, dt);
    const alive = 1 - this.#dead;
    // Happy: perky, with a little bob of the head now and then. Sad: fluffed up, head low.
    const happy = Math.max(0, this.#mood * 2 - 1) * (1 - this.#sleep) * alive;
    const sad = (Math.max(0, -this.#mood) + 0.35 * Math.max(0, 0.5 - this.#mood)) * alive;

    // Wings: fast flaps in flight, folded otherwise.
    const beat = Math.sin(time * 26 + seed) * 0.9 + 0.5;
    bone("wingL").rotation.z = -beat * this.#flap;
    bone("wingR").rotation.z = beat * this.#flap;

    // Body: leans forward in flight, fluffs up asleep or unwell, breathes.
    const body = bone("body");
    body.rotation.x = 0.6 * this.#flap;
    const fluff =
      1 + 0.1 * Math.max(this.#sleep, this.#sick, sad) + Math.sin(time * 3 + seed) * 0.015 * alive;
    body.scale.setScalar(fluff);

    const root = bone("root");
    root.position.y = this.#rootY + Math.abs(Math.sin(time * 9 + seed)) * 0.012 * this.#hop;
    root.rotation.z = 1.45 * this.#dead;

    // Head: quick looks around, pecks to eat, tucked back asleep.
    const head = bone("head");
    const glance = Math.round(Math.sin(time * 0.8 + seed * 4) * 2) * 0.35;
    head.rotation.y = glance * (1 - this.#sleep) * (1 - this.#eat) * alive + 2.3 * this.#sleep;
    head.rotation.x =
      (0.7 + Math.sin(time * 14) * 0.25) * this.#eat +
      0.4 * this.#sleep +
      0.25 * this.#sick +
      0.2 * sad -
      0.12 * happy * smoothstep(0.85, 1, Math.sin(time * 2.1 + seed * 3)) * (1 - this.#eat);

    // Tail bobs a little with each breath; droops when unwell.
    bone("tail").rotation.x =
      Math.sin(time * 3 + seed) * 0.05 * alive + 0.25 * Math.max(this.#sick, sad);

    const open =
      Math.min(blink(time, seed), 1 - 0.5 * this.#sick, 1 - 0.25 * sad) *
      (1 - 0.92 * Math.max(this.#sleep, this.#dead));
    bone("eyes").scale.y = Math.max(0.08, open);
  }
}

export function createAnimator(bones: readonly Bone[], _look: Look, _breed: Breed): Animator {
  return new BirdAnimator(bones);
}

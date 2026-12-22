import { type Bone, type BufferGeometry, Color, Vector3 } from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, blink, boneMap } from "../animation/animator.ts";
import { type Detail, paintSolid, paintVertices, smoothstep } from "../kit/paint.ts";
import { ball, beadEye, cone, flatPart } from "../kit/parts.ts";
import { RigBuilder, type RigModel, type Skin, chain } from "../kit/rig.ts";
import { type Section, smoothSections, sweep, tube } from "../kit/sweep.ts";
import { palette } from "../palette.ts";
import type { Look, QuadrupedLook } from "./looks.ts";
import { buildSculptedQuadruped } from "./sculptedQuadruped.ts";

/**
 * Dogs and cats: one builder, every breed's look is numbers (render/models/looks.ts).
 * The model faces +z, stands on y = 0, and is built in meters.
 */

const back = new Color();
const belly = new Color();
const other = new Color();

function asQuadruped(look: Look): QuadrupedLook {
  if (look.model !== "quadruped") throw new Error("quadruped model needs a quadruped look");
  return look;
}

/** Where things are on the body, shared by the builder and the animator. */
function layout(look: QuadrupedLook) {
  const w = look.body.width + look.fluff;
  const h = look.body.height + look.fluff;
  const len = look.body.length;
  const elev = look.body.elevation;
  const zBack = -len / 2;
  const zFront = len / 2;
  const lean = look.neck.lean;
  const dir = new Vector3(0, Math.cos(lean), Math.sin(lean));
  const neckStart = new Vector3(0, elev + 0.35 * h, zFront - 0.12 * len);
  const r = look.head.radius + look.fluff * 0.5;
  const head = neckStart.clone().addScaledVector(dir, look.neck.length + 0.55 * r);
  return { w, h, len, elev, zBack, zFront, dir, neckStart, head, r };
}

export function buildModel(anyLook: Look, detail: Detail): RigModel {
  const look = asQuadruped(anyLook);
  if (look.sculpted) return buildSculptedQuadruped(look, detail);
  const { w, h, len, elev, zBack, zFront, dir, neckStart, head, r } = layout(look);
  const c = look.colors;
  const radial = 8 + detail * 3;
  const steps = 2 + detail;
  const rig = new RigBuilder();

  const root = rig.bone("root", -1, 0, elev, 0);
  const hips = rig.bone("hips", root, 0, elev, zBack + 0.15 * len);
  const chest = rig.bone("chest", root, 0, elev, zFront - 0.15 * len);
  const neck = rig.bone("neck", chest, neckStart.x, neckStart.y, neckStart.z);
  const headBone = rig.bone("head", neck, head.x, head.y, head.z);
  const eyes = rig.bone("eyes", headBone, 0, head.y + 0.18 * r, head.z + 0.55 * r);

  back.setHex(palette[c.back]);
  belly.setHex(palette[c.belly]);
  const soft = 0.22 * (1 - c.crisp) + 0.03;

  /** Body color from height: belly color below the belly line, back color above. */
  const coat = (p: Vector3, out: Color, bottom: number, top: number, chestBoost = 0) => {
    const v = (p.y - bottom) / Math.max(1e-6, top - bottom) - chestBoost;
    out.lerpColors(belly, back, smoothstep(c.bellyLine - soft, c.bellyLine + soft, v));
  };

  // Body: a lofted shape along a soft spine, deep at the chest, tucked at the waist.
  const chestSize = look.body.chest;
  const body: Section[] = [
    { x: 0, y: elev + 0.15 * h, z: zBack - 0.45 * w, rx: 0.12 * w, ry: 0.12 * h },
    { x: 0, y: elev + 0.05 * h, z: zBack - 0.12 * w, rx: 0.78 * w, ry: 0.82 * h },
    { x: 0, y: elev, z: zBack + 0.25 * len, rx: 0.95 * w, ry: 0.95 * h },
    { x: 0, y: elev + 0.05 * h, z: 0.05 * len, rx: 0.9 * w, ry: 0.86 * h },
    {
      x: 0,
      y: elev - 0.04 * h * chestSize,
      z: zFront - 0.15 * len,
      rx: chestSize * w,
      ry: chestSize * h,
    },
    { x: 0, y: elev + 0.12 * h, z: zFront + 0.12 * w, rx: 0.65 * w, ry: 0.75 * h },
    { x: 0, y: elev + 0.25 * h, z: zFront + 0.42 * w, rx: 0.12 * w, ry: 0.12 * h },
  ];
  const bodyGeometry = sweep(smoothSections(body, steps), radial);
  const bodyBottom = elev - h * chestSize;
  const bodyTop = elev + h;
  paintVertices(bodyGeometry, (p, out) =>
    coat(p, out, bodyBottom, bodyTop, 0.3 * smoothstep(zFront - 0.3 * len, zFront + 0.3 * w, p.z)),
  );
  rig.add(
    bodyGeometry,
    chain("z", [
      { at: zBack + 0.15 * len, bone: hips },
      { at: zFront - 0.15 * len, bone: chest },
    ]),
  );

  // A ruff of long fur at the chest for long coats.
  if (look.fluff > 0.03) {
    const ruff = ball(w * 0.7, detail);
    ruff.scale(1, 0.95, 0.62);
    ruff.translate(0, elev + 0.05 * h, zFront - 0.02 * len);
    paintSolid(ruff, palette[c.belly]);
    rig.add(ruff, chest);
  }

  // Neck.
  const neckEnd = head.clone().addScaledVector(dir, -0.3 * r);
  const neckFrom = neckStart.clone().addScaledVector(dir, -0.4 * h);
  const neckGeometry = tube(
    [neckFrom, neckStart, neckEnd],
    [0.74 * w, 0.66 * w, 0.72 * r],
    radial,
    new Vector3(0, 0, -1),
  );
  // Neck color: like the body side, lighter toward the throat.
  paintVertices(neckGeometry, (p, out) => {
    const throat = smoothstep(neckStart.z - 0.2 * w, head.z + 0.4 * r, p.z) * 0.6;
    out.lerpColors(back, belly, Math.min(1, throat + (c.crisp > 0.5 ? 0.2 : 0)));
  });
  rig.add(neckGeometry, neck);

  // Head: skull and muzzle as one loft; a flat face for flat-faced breeds.
  const m = look.head.muzzle;
  const mw = look.head.muzzleWidth * r;
  const skull: Section[] = [
    { x: 0, y: 0.05 * r, z: -0.95 * r, rx: 0.3 * r, ry: 0.3 * r },
    { x: 0, y: 0.05 * r, z: -0.6 * r, rx: 0.88 * r, ry: 0.86 * r },
    { x: 0, y: 0, z: -0.05 * r, rx: r, ry: 0.95 * r },
    { x: 0, y: -0.05 * r, z: 0.42 * r, rx: 0.88 * r, ry: 0.8 * r },
  ];
  if (m > 0.01) {
    // A deep, blunt muzzle (dogs and cats are not deer): wide to the end, closed by a short cap.
    skull.push(
      { x: 0, y: -0.26 * r, z: 0.6 * r + 0.3 * m, rx: mw, ry: 0.66 * mw },
      { x: 0, y: -0.32 * r, z: 0.6 * r + 0.8 * m, rx: 0.88 * mw, ry: 0.6 * mw },
      { x: 0, y: -0.32 * r, z: 0.6 * r + m + 0.04 * r, rx: 0.6 * mw, ry: 0.46 * mw },
      { x: 0, y: -0.31 * r, z: 0.6 * r + m + 0.1 * r, rx: 0.16 * mw, ry: 0.14 * mw },
    );
  } else {
    skull.push(
      { x: 0, y: -0.1 * r, z: 0.7 * r, rx: 0.78 * r, ry: 0.66 * r },
      { x: 0, y: -0.12 * r, z: 0.8 * r, rx: 0.25 * r, ry: 0.25 * r },
    );
  }
  const headGeometry = sweep(smoothSections(skull, steps), radial);
  const face = new Color(palette[c.face]);
  paintVertices(headGeometry, (p, out) => {
    // The lower face and muzzle take the face color (a husky's white face).
    const low =
      1 - smoothstep(-0.25 * r - soft * r, -0.1 * r + soft * r, p.y - 0.25 * Math.max(0, p.z));
    const muzzle = m > 0.01 ? smoothstep(0.55 * r, 0.75 * r, p.z) : 0;
    out.lerpColors(back, face, Math.min(1, low + muzzle * 0.7));
  });
  headGeometry.translate(head.x, head.y, head.z);
  rig.add(headGeometry, headBone);

  // Nose: glossy, at the tip of the muzzle.
  const noseSize = m > 0.01 ? 0.3 * mw : 0.12 * r;
  const nose = ball(noseSize, 0);
  nose.scale(1.25, 0.8, 0.9);
  const noseZ = m > 0.01 ? 0.6 * r + m + 0.06 * r : 0.82 * r;
  const noseY = m > 0.01 ? -0.32 * r + 0.36 * mw : -0.08 * r;
  nose.translate(head.x, head.y + noseY, head.z + noseZ);
  rig.add(paintSolid(nose, palette[c.nose]), headBone, true);

  // Eyes: glossy beads, a little to the sides.
  const cat = look.ears.shape === "cat";
  const eyeRadius = (cat ? 0.19 : 0.13) * r;
  for (const side of [-1, 1]) {
    const eye = beadEye(eyeRadius, palette[c.iris], detail);
    eye.rotateY(side * (cat ? 0.25 : 0.4));
    eye.translate(
      head.x + side * 0.42 * r,
      head.y + 0.18 * r,
      head.z + (m > 0.01 ? 0.6 : 0.68) * r,
    );
    rig.add(eye, eyes, true);
  }

  // Ears.
  const s = look.ears.size;
  const inner = new Color(palette[c.innerEar]);
  for (const side of [-1, 1]) {
    let ear: BufferGeometry;
    let base: Vector3;
    if (look.ears.shape === "drop") {
      ear = flatPart(
        [
          [-0.25 * s, 0],
          [0.3 * s, -0.04 * s],
          [0.42 * s, -0.55 * s],
          [0.22 * s, -0.95 * s],
          [-0.08 * s, -1 * s],
          [-0.3 * s, -0.6 * s],
        ],
        0.14 * s,
      );
      ear.rotateY(Math.PI / 2);
      ear.rotateZ(side * 0.22);
      base = new Vector3(side * 0.74 * r, 0.52 * r, -0.12 * r);
      paintVertices(ear, (_p, out) => out.copy(back).multiplyScalar(0.92));
    } else {
      // A pointed ear with some depth: a flattened four-sided pyramid, inner color in front.
      ear = cone(0.5 * s, s, 4);
      ear.rotateX(-Math.PI / 2);
      ear.rotateY(Math.PI / 4);
      ear.scale(1, 1, cat ? 0.45 : 0.38);
      ear.translate(0, s / 2, 0);
      paintVertices(ear, (p, out) => {
        const inside = p.z > 0.02 * s && Math.abs(p.x) < 0.3 * s * (1 - p.y / s);
        out.copy(inside ? inner : back);
      });
      ear.rotateX(-0.15);
      ear.rotateY(side * (cat ? 0.35 : 0.25));
      ear.rotateZ(-side * (cat ? 0.3 : 0.18));
      base = new Vector3(side * (cat ? 0.55 : 0.45) * r, 0.68 * r, -0.15 * r);
    }
    ear.translate(head.x + base.x, head.y + base.y, head.z + base.z);
    const earBone = rig.bone(
      side < 0 ? "earL" : "earR",
      headBone,
      head.x + base.x,
      head.y + base.y,
      head.z + base.z,
    );
    rig.add(ear, earBone);
  }

  // Legs: muscled at the top, tapered below; a knee (front wrist, back hock) bends in stride.
  const legR = look.legs.radius;
  const legColor = new Color(palette[c.legs]);
  for (const [name, side, front] of [
    ["legFL", -1, true],
    ["legFR", 1, true],
    ["legBL", -1, false],
    ["legBR", 1, false],
  ] as const) {
    const x = side * 0.52 * w;
    const zf = front ? zFront - 0.14 * len : zBack + 0.14 * len;
    const top = elev - 0.1 * h;
    const knee = front ? elev * 0.3 : elev * 0.36;
    const points = front
      ? [
          { x, y: top + 0.4 * h, z: zf - 0.02 * elev },
          { x, y: elev * 0.62, z: zf + 0.01 * elev },
          { x, y: knee, z: zf + 0.02 * elev },
          { x, y: legR * 1.4, z: zf + 0.03 * elev },
          { x, y: legR * 0.75, z: zf + 0.06 * elev },
        ]
      : [
          { x, y: top + 0.4 * h, z: zf + 0.04 * elev },
          { x, y: elev * 0.62, z: zf - 0.1 * elev },
          { x, y: knee, z: zf - 0.1 * elev },
          { x, y: legR * 1.4, z: zf - 0.02 * elev },
          { x, y: legR * 0.75, z: zf + 0.02 * elev },
        ];
    const feather = look.fluff * 0.6;
    const radii = front
      ? [legR * 1.7 + feather, legR * 1.3 + feather, legR * 1.0, legR * 0.95, legR * 1.05]
      : [legR * 2.2 + feather, legR * 1.5 + feather, legR * 0.95, legR * 0.9, legR * 1.05];
    const leg = sweep(
      smoothSections(
        points.map((p, i) => ({ ...p, rx: radii[i] ?? 0, ry: (radii[i] ?? 0) * 1.08 })),
        steps,
      ),
      6 + detail * 2,
      new Vector3(0, 0, 1),
    );
    const footZ = (points[4]?.z ?? zf) + 0.02 * elev;
    const paw = ball(legR * 1.2, 0);
    paw.scale(1.05, 0.65, 1.3);
    paw.translate(x, legR * 0.7, footZ);
    for (const part of [leg, paw]) {
      paintVertices(part, (p, out) => {
        coat(p, other, bodyBottom, bodyTop);
        out.lerpColors(legColor, other, smoothstep(elev * 0.45, elev * 0.95, p.y));
      });
    }
    const upper = rig.bone(name, front ? chest : hips, x, top, zf);
    const kneeZ = points[2]?.z ?? zf;
    const lower = rig.bone(`${name}2`, upper, x, knee, kneeZ);
    const blend = 0.06 * elev;
    rig.add(
      leg,
      chain("y", [
        { at: knee + blend, bone: upper },
        { at: knee - blend, bone: lower },
      ]),
    );
    rig.add(paw, lower);
  }

  // Tail: a curve from the rump, hanging down or curled over the back.
  const tailBase = new Vector3(0, elev + 0.45 * h, zBack - 0.15 * w);
  const curl = look.tail.curl;
  const segments = 6;
  const segment = look.tail.length / segments;
  let angle = -1.1 + 2 * curl;
  const turn = 0.4 + 3.2 * curl ** 1.5;
  const path: Vector3[] = [tailBase.clone()];
  for (let i = 0; i < segments; i++) {
    angle += turn / segments;
    const last = path[path.length - 1] as Vector3;
    path.push(
      last.clone().add(new Vector3(0, Math.sin(angle) * segment, -Math.cos(angle) * segment)),
    );
  }
  const tailRadii = path.map((_, i) => {
    const t = i / segments;
    return (
      look.tail.radius * (1 - 0.55 * t) +
      look.tail.plume * Math.sin(Math.PI * Math.min(1, t * 1.15)) +
      0.002
    );
  });
  const tailTip = new Color(palette[c.tailTip ?? c.back]);
  const tailGeometry = sweep(
    smoothSections(
      path.map((p, i) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        rx: tailRadii[i] ?? 0,
        ry: tailRadii[i] ?? 0,
      })),
      steps,
    ),
    radial,
    new Vector3(1, 0, 0),
  );
  const tailBones = [0, 2, 4].map((i, k) => {
    const p = path[i] as Vector3;
    return rig.bone(`tail${k}`, k === 0 ? hips : rig.bones.length - 1, p.x, p.y, p.z);
  });
  const tailSkin: Skin = (x, y, z) => {
    // Along the tail: find the nearest point of the path, then blend bones by it.
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < path.length; i++) {
      const p = path[i] as Vector3;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    const t = best / 2;
    const k = Math.min(1, Math.floor(t));
    const f = Math.min(1, t - k);
    const a = tailBones[k] as number;
    const b = tailBones[Math.min(2, k + 1)] as number;
    return best >= 4 ? [tailBones[2] as number, tailBones[2] as number, 1] : [a, b, 1 - f];
  };
  paintVertices(tailGeometry, (p, out) => {
    const along = p.distanceTo(tailBase) / look.tail.length;
    out.lerpColors(back, tailTip, smoothstep(0.65, 0.9, along));
  });
  rig.add(tailGeometry, tailSkin);

  return rig.build();
}

/**
 * How each kind moves: dogs trot (diagonal legs together) and wag fast; cats
 * walk (one foot after another, a four-beat gait), sway their tails slowly and
 * now and then flick the tip.
 */
type Manner = {
  wag: number;
  wagSpeed: number;
  /** Phase offsets of the legs in a stride (FL, FR, BL, BR), as fractions of a cycle. */
  gait: readonly [number, number, number, number];
  /** How often the pet lowers its head to sniff about while idle (0: never). */
  sniff: number;
};

const DOG: Manner = { wag: 0.5, wagSpeed: 9, gait: [0, 0.5, 0.5, 0], sniff: 1 };
const CAT: Manner = { wag: 0.25, wagSpeed: 1.6, gait: [0, 0.5, 0.75, 0.25], sniff: 0.4 };
const LEGS = ["legFL", "legFR", "legBL", "legBR"] as const;

class QuadrupedAnimator implements Animator {
  #look: QuadrupedLook;
  #manner: Manner;
  #stride: number;
  #run: number;
  #rootY: number;
  #root: Bone;
  #chest: Bone;
  #hips: Bone;
  #neck: Bone;
  #head: Bone;
  #eyes: Bone;
  #earL: Bone;
  #earR: Bone;
  #tail: [Bone, Bone, Bone];
  #upper: Bone[];
  #lower: Bone[];
  #walk = 0;
  #sleep = 0;
  #eat = 0;
  #sick = 0;
  #dead = 0;
  #phase = 0;
  /** Mood, eased so expressions change gently. */
  #mood = 1;

  constructor(bones: readonly Bone[], look: QuadrupedLook, breed: Breed) {
    const bone = boneMap(bones);
    this.#look = look;
    this.#manner = breed.kind === "dog" ? DOG : CAT;
    this.#stride = look.body.elevation * 1.7;
    this.#run = breed.speed.run;
    this.#root = bone("root");
    this.#rootY = this.#root.position.y;
    this.#chest = bone("chest");
    this.#hips = bone("hips");
    this.#neck = bone("neck");
    this.#head = bone("head");
    this.#eyes = bone("eyes");
    this.#earL = bone("earL");
    this.#earR = bone("earR");
    this.#tail = [bone("tail0"), bone("tail1"), bone("tail2")];
    this.#upper = LEGS.map((name) => bone(name));
    this.#lower = LEGS.map((name) => bone(`${name}2`));
  }

  update(p: PoseInput): void {
    const { dt, time, seed } = p;
    const elev = this.#look.body.elevation;
    const manner = this.#manner;
    const moving = p.action === "move" ? Math.min(1, p.speed / Math.max(0.05, this.#run * 0.3)) : 0;
    const dead = p.state === "dead";
    this.#walk = approach(this.#walk, moving, 8, dt);
    this.#sleep = approach(this.#sleep, p.action === "sleep" || dead ? 1 : 0, 3, dt);
    this.#eat = approach(this.#eat, p.action === "eat" ? 1 : 0, 6, dt);
    this.#sick = approach(this.#sick, p.state === "sick" || p.state === "dying" ? 1 : 0, 1.5, dt);
    this.#dead = approach(this.#dead, dead ? 1 : 0, 1, dt);
    this.#mood = approach(this.#mood, p.mood, 0.8, dt);
    // Happy: livelier tail, a happy squint now and then. Sad: head, ears and tail droop.
    const happy = Math.max(0, this.#mood * 2 - 1);
    const sad = Math.max(0, -this.#mood) + 0.35 * Math.max(0, 0.5 - this.#mood);
    const awake = 1 - this.#sleep;
    const alive = 1 - this.#dead;
    const walk = this.#walk * awake;

    // Gait: each leg swings on its own timing; the knee lifts the foot as the leg swings forward.
    const fast = Math.min(1, p.speed / this.#run);
    this.#phase += (dt * p.speed * Math.PI * 2) / (this.#stride * (1 + 0.6 * fast));
    const reach = 0.32 + 0.22 * fast;
    const fold = -1.35 * this.#sleep;
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const a = this.#phase + (manner.gait[i] ?? 0) * Math.PI * 2;
      const swing = Math.sin(a) * reach * walk;
      // Moving forward while sin(a) falls: that's when the foot is in the air.
      const lift = Math.max(0, -Math.cos(a)) * walk * (0.5 + 0.4 * fast);
      const upper = this.#upper[i] as Bone;
      const lower = this.#lower[i] as Bone;
      upper.rotation.x = swing + (front ? fold : fold * 0.9) - (front ? 0 : lift * 0.35);
      // Front wrists fold back; back hocks fold forward, then the foot follows.
      lower.rotation.x = front ? lift * 1.1 : -lift * 0.2 + lift * 0.9;
      if (this.#sleep > 0.01) lower.rotation.x += (front ? 0.2 : 0.9) * this.#sleep;
    }

    // Body: bobs twice a stride and rolls a little with it; breathes; shifts its weight when idle.
    const root = this.#root;
    const breathe = Math.sin(time * (2 + this.#sick) + seed) * 0.014 * alive;
    const lying = (elev - (this.#look.body.height + this.#look.fluff) * 1.05) * this.#sleep;
    const idle = awake * (1 - this.#walk) * alive;
    root.position.y =
      this.#rootY +
      Math.abs(Math.cos(this.#phase)) * 0.03 * elev * walk -
      0.012 * elev * walk -
      lying;
    root.rotation.z =
      1.25 * this.#dead +
      Math.sin(this.#phase) * 0.03 * walk +
      Math.sin(time * 0.31 + seed) * 0.02 * idle;
    this.#hips.rotation.y = Math.sin(this.#phase) * 0.06 * walk;
    this.#chest.scale.setScalar(1 + breathe);

    // Head: looks around when idle (and now and then sniffs the floor), down to eat,
    // low when sick or asleep, nods a little in stride.
    const sniffing =
      manner.sniff *
      smoothstep(0.86, 0.97, Math.sin(time * 0.21 + seed * 2.3)) *
      idle *
      (1 - this.#eat);
    const glance =
      (Math.sin(time * 0.37 + seed * 3) + Math.sin(time * 0.23 + seed)) *
      0.3 *
      awake *
      (1 - this.#eat) *
      (1 - sniffing) *
      alive;
    this.#neck.rotation.x =
      0.95 * this.#eat +
      0.75 * sniffing +
      0.55 * this.#sleep +
      0.4 * this.#sick * awake +
      0.35 * sad * awake * (1 - this.#eat) -
      0.1 * walk +
      Math.cos(this.#phase * 2) * 0.04 * walk;
    this.#head.rotation.y = glance;
    this.#head.rotation.z = Math.sin(time * 0.5 + seed * 7) * 0.08 * idle * (1 - sniffing);
    this.#head.rotation.x =
      Math.sin(time * 9) * 0.08 * this.#eat +
      Math.sin(time * 11) * 0.05 * sniffing +
      0.25 * this.#sleep;

    // Ears twitch now and then, and lie back a little when unwell.
    const twitch = Math.max(0, Math.sin(time * 0.9 + seed * 5) - 0.95) * 6;
    const ears = 0.25 * this.#sick + 0.3 * sad;
    this.#earL.rotation.z = (-twitch * 0.2 - ears) * alive;
    this.#earR.rotation.z = (twitch * 0.15 + ears) * alive;

    // Tail: wags (a happy dog) or sways (a cat, with a flick of the tip); hangs low when unwell.
    const mood = (1 - this.#sick) * awake * alive * (1 - 0.8 * sad);
    const wagSpeed = manner.wagSpeed * (1 + 0.4 * happy);
    const wag =
      Math.sin(time * wagSpeed + seed) * manner.wag * (0.3 + 0.7 * mood) * (1 + 0.4 * happy);
    const tail0 = this.#tail[0];
    const tail1 = this.#tail[1];
    const tail2 = this.#tail[2];
    tail0.rotation.y = wag * alive;
    tail1.rotation.y = Math.sin(time * wagSpeed + seed - 0.8) * manner.wag * 0.7 * alive * mood;
    // The tail points back: turning it by a negative x lowers it.
    tail0.rotation.x =
      0.3 * this.#sleep - 0.1 * walk - 0.5 * this.#sick - 0.5 * sad * awake * (1 - this.#sick);
    tail2.rotation.y =
      0.6 * this.#sleep +
      Math.sin(time * manner.wagSpeed * 2.2 + seed) * 0.25 * mood * (manner === CAT ? 1 : 0);

    // Eyes: blink; half shut when sick, sad, or contentedly eating; a happy
    // squint now and then when all's well; shut asleep.
    const squint = happy * idle * smoothstep(0.9, 0.98, Math.sin(time * 0.43 + seed * 4));
    const open =
      Math.min(
        blink(time, seed),
        1 - 0.45 * this.#sick,
        1 - 0.45 * this.#eat,
        1 - 0.25 * sad,
        1 - 0.5 * squint,
      ) *
      (1 - 0.9 * this.#sleep);
    this.#eyes.scale.y = Math.max(0.08, open);
  }
}

export function createAnimator(bones: readonly Bone[], look: Look, breed: Breed): Animator {
  return new QuadrupedAnimator(bones, asQuadruped(look), breed);
}

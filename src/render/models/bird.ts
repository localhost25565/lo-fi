import { type Bone, Color, SphereGeometry, Vector3 } from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, blink, boneMap } from "../animation/animator.ts";
import { type Detail, paintSolid, smoothstep } from "../kit/paint.ts";
import { RigBuilder, type RigModel } from "../kit/rig.ts";
import { type Field, Sculpt } from "../kit/sculpt.ts";
import { tube } from "../kit/sweep.ts";
import { palette } from "../palette.ts";
import type { BirdLook, Look } from "./looks.ts";
import { type Marking, PLAIN, SIDES, area, paintedMesh, roundMax } from "./pets/pet.ts";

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
const CELL = [0.18, 0.125, 0.09] as const;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function buildModel(anyLook: Look, detail: Detail): RigModel {
  const look = asBird(anyLook);
  const { L, r, hr, legs, axis, center, at, head } = layout(look);
  const c = look.colors;
  const rig = new RigBuilder();
  const backColor = new Color(palette[c.back]);
  const bars = c.wingMarkStyle === "bars";
  const cell = r * (CELL[detail] ?? CELL[1]);
  const scale = r / 0.023;

  const root = rig.bone("root", -1, 0, 0, 0);
  const bodyBone = rig.bone("body", root, center.x, center.y, center.z);
  const neckPoint = at(0.45 * L);
  const headBone = rig.bone("head", bodyBone, neckPoint.x, neckPoint.y, neckPoint.z);
  const eyesBone = rig.bone("eyes", headBone, head.x, head.y + 0.12 * hr, head.z);

  // Body and head as one soft, seamless shape: a plump body leaning back, a
  // round breast, the head sitting down into the shoulders, full cheeks.
  const sculpt = new Sculpt(scale);
  sculpt.capsule(at(-0.48 * L), 0.28 * r, at(0.02 * L), 0.92 * r, {
    bone: bodyBone,
    region: 0,
    blend: 0.01,
  });
  sculpt.ellipsoid(at(0.12 * L).add(v(0, -0.05 * r, 0.25 * r)), v(0.95 * r, 1.0 * r, 0.9 * r), {
    bone: bodyBone,
    region: 0,
    blend: 0.008,
  });
  sculpt.capsule(at(0.3 * L), 0.75 * r, head, 0.8 * hr, {
    bone: bodyBone,
    bone2: headBone,
    region: 0,
    blend: 0.008,
  });
  sculpt.ellipsoid(head, v(0.98 * hr, 0.95 * hr, 1.0 * hr), {
    bone: headBone,
    region: 0,
    blend: 0.004,
  });
  for (const s of [-1, 1]) {
    sculpt.ellipsoid(
      head.clone().add(v(s * 0.38 * hr, -0.32 * hr, 0.3 * hr)),
      v(0.55 * hr, 0.5 * hr, 0.55 * hr),
      {
        bone: headBone,
        region: 0,
        blend: 0.004,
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
      sculpt.cone(base, 0.24 * hr, tip, 0.1 * hr, 0.6, v(1, 0, 0), {
        bone: headBone,
        region: 0,
        blend: 0.003,
      });
    }
  }
  // Colors: a lighter breast, the head's cap (barred at the back on a budgie), round cheeks.
  const markings: Marking[] = [
    [
      c.belly,
      area((a) =>
        a.ellipsoid(
          center.clone().add(v(0, -0.15 * r, 1.05 * r)),
          v(0.72 * r, 1.25 * r, 0.8 * r),
          PLAIN,
        ),
      ),
    ],
    // The edge of the cap runs lower in front, like a bib.
    [c.head, (_x, y, z) => 0.94 * (head.y - 0.62 * hr - 0.3 * (z - head.z) - y)],
  ];
  if (bars)
    markings.push([
      c.nape,
      (_x, y, z) => {
        const up = (y - head.y) / hr;
        const back = (z - head.z) / hr;
        const stripe = Math.abs(((((up + 0.75) / 0.34) % 1) + 1) % 1) - 0.5;
        return (
          hr *
          Math.max(
            roundMax(Math.abs(stripe) * 0.34 - 0.075, back + 0.3, 0.06),
            -0.7 - up,
            up - 0.62,
          )
        );
      },
    ]);
  // Cheeks are round as seen from the side.
  markings.push([
    c.cheek,
    (_x, y, z) => Math.hypot(y - head.y + 0.3 * hr, z - head.z - 0.36 * hr) - c.cheekSize * hr,
  ]);
  const finish = { coat: c.back, markings, reach: 0.6 * r, body: sculpt };
  const body = paintedMesh(sculpt, cell, finish);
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

  // Beak: short and hooked, pointing a little down; a budgie's cere sits above it.
  const bs = look.beak.size;
  const beakBase = head.clone().add(v(0, -0.12 * hr, 0.8 * hr));
  const beak = new Sculpt(scale);
  beak.cone(
    beakBase,
    0.56 * bs,
    beakBase.clone().add(v(0, -0.62 * bs, 0.72 * bs)),
    0.1 * bs,
    0.9,
    v(1, 0, 0),
    PLAIN,
  );
  rig.add(paintSolid(beak.mesh(0.6 * cell), palette[look.beak.color]), headBone);
  if (look.beak.cere) {
    const cere = new Sculpt(scale);
    for (const s of SIDES)
      cere.ellipsoid(
        beakBase.clone().add(v(s * 0.2 * bs, 0.42 * bs, 0.12 * bs)),
        v(0.3 * bs, 0.24 * bs, 0.3 * bs),
        { ...PLAIN, blend: 0.0015 },
      );
    rig.add(paintSolid(cere.mesh(0.6 * cell), palette[look.beak.cere]), headBone);
  }

  // Eyes: plain black, almost flat on the sides of the face.
  for (const side of SIDES) {
    const direction = v(-side, -0.03, -0.8).normalize();
    const target = head.clone().add(v(side * 0.55 * hr, 0.1 * hr, 0.45 * hr));
    const hit =
      sculpt.hit(target.clone().addScaledVector(direction, -0.1), direction, 0.2) ?? target;
    const radius = 0.19 * hr;
    const eye = new SphereGeometry(radius, 10 + detail * 5, 8 + detail * 3);
    eye.deleteAttribute("uv");
    eye.scale(1, 1.1, 0.45);
    eye.rotateY(Math.atan2(-direction.x, -direction.z));
    eye.translate(hit.x, hit.y, hit.z);
    rig.add(paintSolid(eye, palette.eyeBlack), eyesBone, true);
  }

  // Wings folded along the sides: soft, slightly cupped, with barring (budgie)
  // or a white shoulder patch (cockatiel), and darker flight feathers at the tip.
  const wl = look.wing.length;
  const flight = backColor.clone().multiplyScalar(0.66);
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
    // Barring on a budgie, a white patch on a cockatiel, and darker flight feathers behind both.
    const along: Field = (x, y, z) =>
      ((x - shoulder.x) * tipDirection.x +
        (y - shoulder.y) * tipDirection.y +
        (z - shoulder.z) * tipDirection.z) /
      wl;
    const wingMarks: Marking[] = [];
    if (bars)
      wingMarks.push([
        c.wingMark,
        (x, y, z) => {
          // Scallops: bars that bow toward the tail.
          const bow = ((y - shoulder.y) * 0.78 - (z - shoulder.z) * 0.62) / r;
          const t = along(x, y, z) + 0.07 * bow * bow;
          return wl * (Math.abs(((((t / 0.125) % 1) + 1) % 1) - 0.5) * 0.125 - 0.024);
        },
      ]);
    else
      wingMarks.push([
        c.wingMark,
        (x, y, z) => {
          const t = along(x, y, z);
          return Math.max(
            wl * (Math.abs(t - 0.3) - 0.2),
            y - (shoulder.y - 0.1 * r - 0.35 * t * wl),
          );
        },
      ]);
    wingMarks.push([flight, (x, y, z) => wl * (0.62 - along(x, y, z))]);
    rig.add(
      paintedMesh(wing, cell * 0.6, {
        coat: c.wing,
        markings: wingMarks,
        reach: 0.3 * r,
        body: wing,
      }),
      wingBone,
    );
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
  const tailTip = new Color(palette[c.tail]).multiplyScalar(0.72);
  rig.add(
    paintedMesh(tailSculpt, cell * 0.7, {
      coat: c.tail,
      markings: [
        [
          tailTip,
          (x, y, z) =>
            0.68 * tl -
            (x - tailRoot.x) * tailDirection.x -
            (y - tailRoot.y) * tailDirection.y -
            (z - tailRoot.z) * tailDirection.z,
        ],
      ],
      reach: 0.3 * r,
      body: tailSculpt,
    }),
    tailBone,
  );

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

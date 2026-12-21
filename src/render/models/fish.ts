import { type Bone, type BufferGeometry, Color } from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, boneMap } from "../animation/animator.ts";
import { type Detail, paintVertices, smoothstep } from "../kit/paint.ts";
import { beadEye, flatPart } from "../kit/parts.ts";
import { RigBuilder, type RigModel, chain } from "../kit/rig.ts";
import { type Section, smoothSections, sweep } from "../kit/sweep.ts";
import { palette } from "../palette.ts";
import type { FishLook, Look } from "./looks.ts";

/**
 * Fish: a body that bends in a wave from head to tail, with thin fins paler
 * toward their edges. Faces +z, centered on the origin, built in meters.
 */

function asFish(look: Look): FishLook {
  if (look.model !== "fish") throw new Error("fish model needs a fish look");
  return look;
}

/** A vertical fin: an outline in (z, y), extruded thin across x. */
function fin(outline: [number, number][], thickness: number): BufferGeometry {
  const geometry = flatPart(outline, thickness);
  geometry.rotateY(-Math.PI / 2);
  return geometry;
}

export function buildModel(anyLook: Look, detail: Detail): RigModel {
  const look = asFish(anyLook);
  const { length: L, height: H, width: W } = look.body;
  const c = look.colors;
  const rig = new RigBuilder();
  const back = new Color(palette[c.back]);
  const belly = new Color(palette[c.belly]);
  const finColor = new Color(palette[c.fin]);
  const finEdge = new Color(palette[c.finEdge]);
  const tint = new Color();

  // Spine bones: the body bends at each, in a wave from head to tail.
  const root = rig.bone("root", -1, 0, 0, 0.15 * L);
  const s1 = rig.bone("s1", root, 0, 0, -0.05 * L);
  const s2 = rig.bone("s2", s1, 0, 0, -0.25 * L);
  const s3 = rig.bone("s3", s2, 0, 0, -0.45 * L);
  const spine = chain("z", [
    { at: 0.15 * L, bone: root },
    { at: -0.05 * L, bone: s1 },
    { at: -0.25 * L, bone: s2 },
    { at: -0.45 * L, bone: s3 },
  ]);

  // Body: deep in front, narrowing to the tail.
  const profile: [number, number, number, number][] = [
    [0.5, 0.06, 0.06, -0.06],
    [0.38, 0.38, 0.36, -0.02],
    [0.15, 0.5, 0.5, 0],
    [-0.1, 0.44, 0.44, 0],
    [-0.32, 0.27, 0.25, 0],
    [-0.45, 0.14, 0.16, 0],
    [-0.52, 0.08, 0.2, 0],
  ];
  const sections: Section[] = profile.map(([z, rx, ry, y]) => ({
    x: 0,
    y: y * H,
    z: z * L,
    rx: rx * W,
    ry: ry * H,
  }));
  const body = sweep(smoothSections(sections, 2 + detail), 8 + detail * 3);
  paintVertices(body, (p, out) => {
    out.lerpColors(belly, back, smoothstep(-0.1, 0.25, p.y / H));
    // Blush into the fin color toward the tail (a betta's pale body into red fins).
    out.lerp(finColor, c.blush * smoothstep(0.1 * L, -0.5 * L, p.z));
    // Faint bands across the body, soft-edged.
    if (c.bands > 0) out.multiplyScalar(1 - c.bands * (0.5 + 0.5 * Math.sin((p.z / L) * 30)));
  });
  rig.add(body, spine);

  for (const side of [-1, 1]) {
    // Set into the head, not stuck on: only the front of the bead shows.
    const eye = beadEye(0.115 * H, palette[c.iris], detail);
    eye.rotateY(side * 1.25);
    eye.translate(side * 0.3 * W, 0.08 * H, 0.34 * L);
    rig.add(eye, root, true);
  }

  const thickness = 0.06 * W;
  /** Fin color, paler or deeper toward the edge (`t` 0 at the body, 1 at the edge). */
  const finPaint = (t: number, out: Color) =>
    out.lerpColors(finColor, finEdge, smoothstep(0.3, 1, t));

  // Tail fin: forked (goldfish) or a soft, drooping veil (betta), with a scalloped edge.
  const TL = look.tail.length;
  const TH = look.tail.height;
  const flow = look.tail.flow;
  const tail: [number, number][] = [[0, 0.12 * H]];
  if (flow > 0.5) {
    const n = 14;
    for (let k = 0; k <= n; k++) {
      const a = Math.PI / 2 - (Math.PI * k) / n;
      const scallop = 1 - 0.06 * (k % 2);
      const x = -TL * (0.3 + 0.7 * Math.cos(a)) * scallop;
      const droop = flow * 0.35 * TH * (1 - Math.sin(a)) * 0.5;
      tail.push([x, (TH / 2) * Math.sin(a) * (0.85 + 0.15 * Math.cos(a)) - droop]);
    }
  } else {
    tail.push(
      [-0.55 * TL, 0.45 * TH],
      [-TL, 0.55 * TH],
      [-TL * (1 - 0.55 * look.tail.fork), 0],
      [-TL, -0.55 * TH],
      [-0.55 * TL, -0.45 * TH],
    );
  }
  tail.push([0, -0.12 * H]);
  const tailFin = fin(tail, thickness);
  paintVertices(tailFin, (p, out) => finPaint(-p.z / TL, out));
  tailFin.translate(0, 0, -0.5 * L);
  rig.add(tailFin, s3);

  // Dorsal fin on the back, anal fin underneath: rounded, long fins trailing back.
  const placeFin = (spec: FishLook["dorsal"], up: 1 | -1) => {
    const front = 0.5 * L - spec.start * L;
    const reach = spec.length * (1 + 0.45 * flow);
    const rear = front - spec.length;
    const baseY = up * 0.3 * H;
    const outline: [number, number][] = [[front, baseY]];
    const n = 8;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const rise = Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.85)) ** 0.6;
      const height = spec.height * (0.55 + 0.45 * Math.sin(Math.PI * 0.5 * Math.min(1, t * 2.5)));
      outline.push([front - t * reach, baseY + up * height * Math.max(0.15, rise)]);
    }
    outline.push([rear, baseY]);
    const geometry = fin(up > 0 ? outline : outline.reverse(), thickness);
    paintVertices(geometry, (p, out) => finPaint((up * (p.y - baseY)) / spec.height, out));
    rig.add(geometry, spine);
  };
  placeFin(look.dorsal, 1);
  placeFin(look.anal, -1);

  // Pectoral fins behind the gills.
  const pec = look.pectoral;
  for (const side of [-1, 1]) {
    const geometry = flatPart(
      [
        [0, 0],
        [-0.6 * pec, 0.35 * pec],
        [-1.2 * pec, 0],
        [-0.6 * pec, -0.3 * pec],
      ],
      thickness * 0.8,
    );
    paintVertices(geometry, (p, out) => {
      finPaint(-p.x / (1.2 * pec), tint);
      out.copy(tint);
    });
    geometry.rotateY(-Math.PI / 2 + side * 0.6);
    geometry.translate(side * 0.42 * W, -0.15 * H, 0.18 * L);
    const pecBone = rig.bone(
      side < 0 ? "pecL" : "pecR",
      root,
      side * 0.42 * W,
      -0.15 * H,
      0.18 * L,
    );
    rig.add(geometry, pecBone);
  }

  return rig.build();
}

class FishAnimator implements Animator {
  #bone: (name: string) => Bone;
  #run: number;
  #phase = 0;
  #swim = 0;
  #sleep = 0;
  #eat = 0;
  #sick = 0;
  #dead = 0;

  constructor(bones: readonly Bone[], breed: Breed) {
    this.#bone = boneMap(bones);
    this.#run = breed.speed.run;
  }

  update(p: PoseInput): void {
    const { dt, time, seed } = p;
    const bone = this.#bone;
    const dead = p.state === "dead";
    this.#swim = approach(this.#swim, Math.min(1, p.speed / this.#run), 6, dt);
    this.#sleep = approach(this.#sleep, p.action === "sleep" && !dead ? 1 : 0, 2, dt);
    this.#eat = approach(this.#eat, p.action === "eat" ? 1 : 0, 8, dt);
    this.#sick = approach(this.#sick, p.state === "sick" || p.state === "dying" ? 1 : 0, 1.2, dt);
    this.#dead = approach(this.#dead, dead ? 1 : 0, 0.8, dt);
    const alive = 1 - this.#dead;
    const calm = 1 - 0.7 * Math.max(this.#sleep, this.#sick);

    // A wave travels from head to tail: bigger and faster when swimming fast.
    this.#phase += dt * (1.5 + 9 * this.#swim) * calm * alive;
    const amplitude = (0.12 + 0.35 * this.#swim) * calm * alive;
    bone("s1").rotation.y = amplitude * 0.35 * Math.sin(this.#phase * Math.PI * 2);
    bone("s2").rotation.y = amplitude * 0.7 * Math.sin(this.#phase * Math.PI * 2 - 1);
    bone("s3").rotation.y = amplitude * Math.sin(this.#phase * Math.PI * 2 - 2);

    // Pectoral fins flutter, held tight when unwell.
    const flutter = (0.35 + Math.sin(time * 7 + seed) * 0.3) * (1 - this.#sick) * alive;
    bone("pecL").rotation.y = -flutter;
    bone("pecR").rotation.y = flutter;

    // Unwell fish list to one side; nose down to eat; lies on its side once gone.
    const root = bone("root");
    root.rotation.z = 0.45 * this.#sick * alive + (Math.PI / 2) * this.#dead;
    root.rotation.x = (-0.3 + Math.sin(time * 10) * 0.1) * this.#eat + 0.15 * this.#sleep;
  }
}

export function createAnimator(bones: readonly Bone[], _look: Look, breed: Breed): Animator {
  return new FishAnimator(bones, breed);
}

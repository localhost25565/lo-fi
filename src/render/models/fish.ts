import {
  type Bone,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  SphereGeometry,
  Vector3,
} from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, boneMap } from "../animation/animator.ts";
import { type Detail, paintSolid, paintVertices, smoothstep } from "../kit/paint.ts";
import { flatPart } from "../kit/parts.ts";
import { RigBuilder, type RigModel, chain } from "../kit/rig.ts";
import { Sculpt } from "../kit/sculpt.ts";
import { palette } from "../palette.ts";
import type { FishLook, Look } from "./looks.ts";

/**
 * Fish: a body that bends in a wave from head to tail, with thin fins paler
 * toward their edges. Faces +z, centered on the origin, built in meters.
 */

/** Body grid cell per detail level, as a share of the body's height. */
const CELL = [0.15, 0.115, 0.09] as const;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function asFish(look: Look): FishLook {
  if (look.model !== "fish") throw new Error("fish model needs a fish look");
  return look;
}

/**
 * A fin: a thin membrane spread from `base` out to an outline in (z, y),
 * in rings, so its color can change from the body out to the edge. Both
 * faces and the rim are closed; `paint(t, ray, out)` colors it by `t` (0 at
 * the base, 1 at the edge) and `ray` (1 along the fin's rays, 0 between).
 * The outline is resampled finer so the rays read as soft lines.
 */
function fin(
  outline: [number, number][],
  base: [number, number],
  thickness: number,
  rings: number,
  paint: (t: number, ray: number, out: Color) => void,
): BufferGeometry {
  const steps = 2 + rings;
  const fine: [number, number][] = [];
  for (let i = 0; i < outline.length - 1; i++) {
    const [z0, y0] = outline[i] as [number, number];
    const [z1, y1] = outline[i + 1] as [number, number];
    for (let k = 0; k < steps; k++)
      fine.push([z0 + ((z1 - z0) * k) / steps, y0 + ((y1 - y0) * k) / steps]);
  }
  fine.push(outline[outline.length - 1] as [number, number]);
  outline = fine;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  const n = outline.length;
  const point = (i: number, k: number): [number, number] => {
    const [z, y] = outline[((i % n) + n) % n] as [number, number];
    const t = k / rings;
    return [base[0] + (z - base[0]) * t, base[1] + (y - base[1]) * t];
  };
  const push = (
    x: number,
    [z, y]: [number, number],
    nx: number,
    ny: number,
    nz: number,
    t: number,
    ray: number,
  ) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    paint(t, ray, color);
    colors.push(color.r, color.g, color.b);
  };
  for (const side of [-1, 1]) {
    const x = (side * thickness) / 2;
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < rings; k++) {
        const a = point(i, k);
        const b = point(i + 1, k);
        const c = point(i + 1, k + 1);
        const d = point(i, k + 1);
        const quad = side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
        const ts = side > 0 ? [k, k, k + 1, k, k + 1, k + 1] : [k, k + 1, k, k, k + 1, k + 1];
        const is = side > 0 ? [i, i + 1, i + 1, i, i + 1, i] : [i, i + 1, i + 1, i, i, i + 1];
        for (let j = 0; j < 6; j++) {
          const ray = (is[j] as number) % 2 === 0 ? 1 : 0;
          push(x, quad[j] as [number, number], side, 0, 0, (ts[j] as number) / rings, ray);
        }
      }
    }
  }
  // The rim, so the fin has a little thickness at its edge.
  for (let i = 0; i < n - 1; i++) {
    const a = point(i, rings);
    const b = point(i + 1, rings);
    const nz = -(b[1] - a[1]);
    const ny = b[0] - a[0];
    const len = Math.hypot(ny, nz) || 1;
    const h = thickness / 2;
    for (const [x, p] of [
      [-h, a],
      [h, a],
      [h, b],
      [-h, a],
      [h, b],
      [-h, b],
    ] as const) {
      push(x, p, 0, ny / len, nz / len, 1, 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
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

  // Body: sculpted from blended shapes, deep and rounded, with a full belly,
  // a soft bulge at the gills, a pouty mouth, and a slim root to the tail.
  const sculpt = new Sculpt(H / 0.05);
  const BODY = 0;
  const LIPS = 1;
  const shape = { bone: root, region: BODY, blend: 0.012 };
  sculpt.ellipsoid(v(0, 0.02 * H, 0.02 * L), v(0.5 * W, 0.5 * H, 0.42 * L), shape);
  sculpt.ellipsoid(v(0, -0.04 * H, 0.27 * L), v(0.44 * W, 0.42 * H, 0.24 * L), shape);
  sculpt.ellipsoid(v(0, -0.14 * H, 0.06 * L), v(0.46 * W, 0.38 * H, 0.3 * L), shape);
  sculpt.capsule(v(0, 0.02 * H, -0.12 * L), 0.3 * H, v(0, 0.02 * H, -0.48 * L), 0.09 * H, shape);
  for (const side of [-1, 1]) {
    sculpt.ellipsoid(v(side * 0.2 * W, -0.06 * H, 0.3 * L), v(0.32 * W, 0.3 * H, 0.12 * L), shape);
  }
  sculpt.ellipsoid(v(0, -0.06 * H, 0.47 * L), v(0.2 * W, 0.08 * H, 0.06 * L), {
    ...shape,
    region: LIPS,
    blend: 0.006,
  });
  sculpt.ellipsoid(v(0, -0.17 * H, 0.46 * L), v(0.17 * W, 0.07 * H, 0.055 * L), {
    ...shape,
    region: LIPS,
    blend: 0.006,
  });
  const body = sculpt.mesh(H * (CELL[detail] ?? 0.12), 0.3);
  const lips = new Color(palette[c.fin]).lerp(back, 0.5);
  const weights = [0, 0];
  paintVertices(body, (p, out) => {
    out.lerpColors(belly, back, smoothstep(-0.25, 0.3, p.y / H));
    // Blush into the fin color toward the tail (a betta's pale body into red fins).
    out.lerp(finColor, c.blush * smoothstep(0.05 * L, -0.5 * L, p.z));
    // Faint bands across the body, soft-edged.
    if (c.bands > 0) out.multiplyScalar(1 - c.bands * (0.5 + 0.5 * Math.sin((p.z / L) * 30)));
    weights[0] = 0;
    weights[1] = 0;
    sculpt.influences(
      p.x,
      p.y,
      p.z,
      0.02 * H,
      () => {},
      (region, w) => {
        weights[region] = (weights[region] ?? 0) + w;
      },
    );
    out.lerp(lips, (weights[LIPS] ?? 0) / ((weights[0] ?? 0) + (weights[1] ?? 0) || 1));
    // Gill cover: a soft curved line behind the head, on the sides.
    const gill = 0.2 * L + 0.1 * L * ((p.y + 0.05 * H) / H) ** 2;
    const side = Math.min(1, Math.abs(p.x) / (0.3 * W));
    out.multiplyScalar(1 - 0.14 * side * (1 - smoothstep(0, 0.035 * L, Math.abs(p.z - gill))));
    // A deeper line along the top of the back, and a soft pale sheen low on the flank.
    out.multiplyScalar(1 - 0.12 * smoothstep(0.3, 0.5, p.y / H));
    out.lerp(belly, 0.25 * side * (1 - smoothstep(0, 0.25, Math.abs(p.y / H + 0.12))));
  });
  rig.add(body, spine);

  // Eyes: plain glossy black beads, set into the sides of the head.
  for (const side of [-1, 1]) {
    const direction = v(-side, 0, -0.35).normalize();
    const target = v(side * 0.3 * W, 0.08 * H, 0.33 * L);
    const at =
      sculpt.hit(target.clone().addScaledVector(direction, -0.2), direction, 0.4) ?? target;
    const radius = 0.11 * H;
    at.addScaledVector(direction, 0.45 * radius);
    const eye = new SphereGeometry(radius, 8 + detail * 4, 6 + detail * 3);
    eye.deleteAttribute("uv");
    eye.scale(0.75, 1, 1);
    eye.translate(at.x, at.y, at.z);
    rig.add(paintSolid(eye, palette.eyeBlack), root, true);
  }

  const thickness = 0.06 * W;
  const rings = 2 + detail;
  // Fins are a little see-through above the low setting (one more draw call per fish).
  const sheer = detail > 0 ? "sheer" : false;
  /** Fin color, paler or deeper toward the edge (`t` 0 at the body, 1 at the edge). */
  const finPaint = (t: number, ray: number, out: Color) => {
    out.lerpColors(finColor, finEdge, smoothstep(0.4, 1, t));
    // Soft rays, a little deeper, fading out toward the pale edge.
    out.multiplyScalar(1 - 0.13 * ray * (1 - smoothstep(0.5, 1, t)));
  };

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
  const tailFin = fin(tail, [0.05 * TL, 0], thickness, rings, finPaint);
  tailFin.translate(0, 0, -0.5 * L);
  rig.add(tailFin, s3, sheer);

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
    const geometry = fin(
      up > 0 ? outline : outline.reverse(),
      [front - 0.5 * spec.length, baseY - up * 0.15 * spec.height],
      thickness,
      rings,
      finPaint,
    );
    rig.add(geometry, spine, sheer);
  };
  placeFin(look.dorsal, 1);
  placeFin(look.anal, -1);

  // Pelvic fins: a slim pair hanging under the belly, angled out a little
  // (long and trailing on a betta).
  const pelvic = 0.32 * H * (1 + 1.2 * flow);
  for (const side of [-1, 1]) {
    const outline: [number, number][] = [
      [0, 0],
      [-0.35 * pelvic, -0.55 * pelvic],
      [-0.75 * pelvic, -0.95 * pelvic],
      [-0.6 * pelvic, -0.7 * pelvic],
      [-0.32 * pelvic, -0.2 * pelvic],
      [-0.25 * pelvic, 0],
    ];
    const geometry = fin(outline, [-0.12 * pelvic, -0.05 * pelvic], thickness, rings, finPaint);
    geometry.rotateZ(side * 0.35);
    geometry.translate(side * 0.18 * W, -0.38 * H, 0.12 * L);
    rig.add(geometry, root, sheer);
  }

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
      finPaint(-p.x / (1.2 * pec), 0, tint);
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
  #mood = 1;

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
    this.#mood = approach(this.#mood, p.mood, 0.8, dt);
    const alive = 1 - this.#dead;
    // Happy: lively fins. Sad: listless, fins held in, nose a little down.
    const happy = Math.max(0, this.#mood * 2 - 1);
    const sad = Math.max(0, -this.#mood) + 0.35 * Math.max(0, 0.5 - this.#mood);
    const calm = 1 - 0.7 * Math.max(this.#sleep, this.#sick, 0.6 * sad);

    // A wave travels from head to tail: bigger and faster when swimming fast.
    this.#phase += dt * (1.5 + 9 * this.#swim) * calm * alive;
    const amplitude = (0.12 + 0.35 * this.#swim) * calm * alive;
    bone("s1").rotation.y = amplitude * 0.35 * Math.sin(this.#phase * Math.PI * 2);
    bone("s2").rotation.y = amplitude * 0.7 * Math.sin(this.#phase * Math.PI * 2 - 1);
    bone("s3").rotation.y = amplitude * Math.sin(this.#phase * Math.PI * 2 - 2);

    // Pectoral fins flutter, held tight when unwell.
    const flutter =
      (0.35 + Math.sin(time * (7 + 4 * happy) + seed) * 0.3) *
      (1 - this.#sick) *
      (1 - 0.6 * sad) *
      alive;
    bone("pecL").rotation.y = -flutter;
    bone("pecR").rotation.y = flutter;

    // Unwell fish list to one side; nose down to eat; lies on its side once gone.
    const root = bone("root");
    root.rotation.z = 0.45 * this.#sick * alive + (Math.PI / 2) * this.#dead;
    root.rotation.x =
      (-0.3 + Math.sin(time * 10) * 0.1) * this.#eat + 0.15 * this.#sleep - 0.12 * sad * alive;
  }
}

export function createAnimator(bones: readonly Bone[], _look: Look, breed: Breed): Animator {
  return new FishAnimator(bones, breed);
}

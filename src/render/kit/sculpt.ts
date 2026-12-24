import { Box3, BufferAttribute, BufferGeometry, Euler, Matrix4, Vector3 } from "three";
import type { Mark } from "./marks.ts";
import type { Skin } from "./rig.ts";

/**
 * Blended shapes: a model described as soft primitives (tapered capsules and
 * ellipsoids) that melt into each other like clay, then turned into one
 * seamless mesh. Necks flow into shoulders and thighs into bellies with no
 * seams, creases or parts poking through. Built once per breed and detail.
 *
 * Each primitive carries bones (for skinning) and a region (for painting):
 * where shapes blend, their bones and regions blend too.
 */

/** One soft shape: its distance function's numbers, how softly it blends in, and its bones and region. */
type Primitive = {
  /** 0: tapered capsule, 1: ellipsoid, 2: rounded box, 3: flattened cone (ears, fins, wings), 4: its own `field`. */
  kind: 0 | 1 | 2 | 3 | 4;
  field?: Field;
  /** Cuts away instead of adding (a mouth opening). */
  carve: boolean;
  /** Only paints: colors what lies inside it, changes no shape (markings). */
  paint: boolean;
  /** Capsule: ends and radii. Ellipsoid: center, radii, inverse rotation. Box: center, half sizes, rounding (`ra`), inverse rotation. */
  a: Vector3;
  b: Vector3;
  ra: number;
  rb: number;
  radii: Vector3;
  inverse: Matrix4 | null;
  /** Blend radius: how far it melts into what's already there. */
  blend: number;
  /** Bone at `a` and at `b` (capsules blend from one to the other along their length). */
  bone: number;
  bone2: number;
  /** Which painted region it belongs to (the model decides what each number means). */
  region: number;
  /** Bounding sphere, to skip far shapes quickly. */
  center: Vector3;
  reach: number;
};

/** Distance to a surface (negative inside), in meters. */
export type Field = (x: number, y: number, z: number) => number;

const q = new Vector3();

function roundCone(p: Primitive, x: number, y: number, z: number): number {
  const { a, b, ra, rb } = p;
  const bx = b.x - a.x;
  const by = b.y - a.y;
  const bz = b.z - a.z;
  const l2 = bx * bx + by * by + bz * bz;
  const rr = ra - rb;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const px = x - a.x;
  const py = y - a.y;
  const pz = z - a.z;
  const t = px * bx + py * by + pz * bz;
  const u = t - l2;
  const cx = px * l2 - bx * t;
  const cy = py * l2 - by * t;
  const cz = pz * l2 - bz * t;
  const x2 = cx * cx + cy * cy + cz * cz;
  const y2 = t * t * l2;
  const z2 = u * u * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(u) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
  if (Math.sign(t) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
  return (Math.sqrt(x2 * a2 * il2) + t * rr) * il2 - ra;
}

function ellipsoid(p: Primitive, x: number, y: number, z: number): number {
  q.set(x - p.a.x, y - p.a.y, z - p.a.z);
  if (p.inverse) q.applyMatrix4(p.inverse);
  const r = p.radii;
  const k0 = Math.hypot(q.x / r.x, q.y / r.y, q.z / r.z);
  const k1 = Math.hypot(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z));
  if (k1 < 1e-9) return -Math.min(r.x, r.y, r.z);
  return (k0 * (k0 - 1)) / k1;
}

function roundBox(p: Primitive, x: number, y: number, z: number): number {
  q.set(x - p.a.x, y - p.a.y, z - p.a.z);
  if (p.inverse) q.applyMatrix4(p.inverse);
  const r = p.radii;
  const qx = Math.abs(q.x) - r.x + p.ra;
  const qy = Math.abs(q.y) - r.y + p.ra;
  const qz = Math.abs(q.z) - r.z + p.ra;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
  return outside + Math.min(Math.max(qx, qy, qz), 0) - p.ra;
}

/** A cone from its base (radius `ra`) to its tip (`rb`) along local y, squashed through local z by `radii.z`. */
function flatCone(p: Primitive, x: number, y: number, z: number): number {
  q.set(x - p.a.x, y - p.a.y, z - p.a.z);
  if (p.inverse) q.applyMatrix4(p.inverse);
  const flat = p.radii.z;
  const h = p.radii.y;
  const qx = Math.hypot(q.x, q.z / flat);
  const qy = q.y;
  const b = (p.ra - p.rb) / h;
  const a = Math.sqrt(Math.max(0, 1 - b * b));
  const k = -b * qx + a * qy;
  let d: number;
  if (k < 0) d = Math.hypot(qx, qy) - p.ra;
  else if (k > a * h) d = Math.hypot(qx, qy - h) - p.rb;
  else d = a * qx + b * qy - p.ra;
  return d * flat;
}

function distanceTo(p: Primitive, x: number, y: number, z: number): number {
  switch (p.kind) {
    case 0:
      return roundCone(p, x, y, z);
    case 1:
      return ellipsoid(p, x, y, z);
    case 2:
      return roundBox(p, x, y, z);
    case 4:
      return (p.field as Field)(x, y, z);
    default:
      return flatCone(p, x, y, z);
  }
}

/** Smooth minimum: the union of two shapes with a soft fillet `k` wide. */
function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export type ShapeOptions = {
  blend?: number;
  bone: number;
  bone2?: number;
  region: number;
  /** Cut this shape away from what's there instead of adding it. */
  carve?: boolean;
  /** Only paint what lies inside this shape (a marking); change no shape. */
  paint?: boolean;
};

type Turned = ShapeOptions & { rotation?: [number, number, number] };

function inverseOf(rotation: [number, number, number] | undefined): Matrix4 | null {
  return rotation
    ? new Matrix4().makeRotationFromEuler(new Euler(rotation[0], rotation[1], rotation[2])).invert()
    : null;
}

export class Sculpt {
  readonly #shapes: Primitive[] = [];
  readonly #blendScale: number;

  /** `blendScale` scales every shape's blend (models written at one size, built at another). */
  constructor(blendScale = 1) {
    this.#blendScale = blendScale;
  }

  /** A capsule from `a` (radius `ra`) to `b` (radius `rb`): legs, necks, tails, muzzles. */
  capsule(a: Vector3, ra: number, b: Vector3, rb: number, options: ShapeOptions): this {
    const center = a.clone().add(b).multiplyScalar(0.5);
    this.#add({
      kind: 0,
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: a.clone(),
      b: b.clone(),
      ra,
      rb,
      radii: new Vector3(),
      inverse: null,
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone2 ?? options.bone,
      region: options.region,
      center,
      reach: a.distanceTo(b) / 2 + Math.max(ra, rb),
    });
    return this;
  }

  /** An ellipsoid at `center` with `radii`, turned by `rotation` (x, y, z radians): bodies, skulls, ears. */
  ellipsoid(center: Vector3, radii: Vector3, options: Turned): this {
    const inverse = inverseOf(options.rotation);
    this.#add({
      kind: 1,
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: center.clone(),
      b: center.clone(),
      ra: 0,
      rb: 0,
      radii: radii.clone(),
      inverse,
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone,
      region: options.region,
      center: center.clone(),
      reach: Math.max(radii.x, radii.y, radii.z),
    });
    return this;
  }

  /**
   * A box with rounded edges (`rounding` meters) at `center`, `half` its size
   * each way, turned by `rotation`: flat planes for muzzles, skulls, paws.
   */
  box(center: Vector3, half: Vector3, rounding: number, options: Turned): this {
    this.#add({
      kind: 2,
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: center.clone(),
      b: center.clone(),
      ra: Math.min(rounding, half.x, half.y, half.z),
      rb: 0,
      radii: half.clone(),
      inverse: inverseOf(options.rotation),
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone,
      region: options.region,
      center: center.clone(),
      reach: half.length(),
    });
    return this;
  }

  /**
   * A cone from `base` (radius `rBase`) to `tip` (radius `rTip`), squashed to
   * `flat` of its thickness through `facing`: pointed ears, fins, wings, beaks.
   */
  cone(
    base: Vector3,
    rBase: number,
    tip: Vector3,
    rTip: number,
    flat: number,
    facing: Vector3,
    options: ShapeOptions,
  ): this {
    const axis = tip.clone().sub(base);
    const length = axis.length();
    axis.normalize();
    const thick = facing.clone().addScaledVector(axis, -facing.dot(axis)).normalize();
    const side = new Vector3().crossVectors(axis, thick);
    const frame = new Matrix4().makeBasis(side, axis, thick);
    this.#add({
      kind: 3,
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: base.clone(),
      b: tip.clone(),
      ra: rBase,
      rb: rTip,
      radii: new Vector3(0, length, flat),
      inverse: frame.invert(),
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone2 ?? options.bone,
      region: options.region,
      center: base.clone().add(tip).multiplyScalar(0.5),
      reach: length / 2 + Math.max(rBase, rTip),
    });
    return this;
  }

  /**
   * An upright body turned from one profile: rings of [height, radius across,
   * radius through], bottom to top, joined by a smooth curve. Cleaner than
   * overlapping shapes where the surface should run straight.
   */
  loft(
    at: Vector3,
    rings: readonly (readonly [number, number, number])[],
    options: ShapeOptions,
  ): this {
    const low = (rings[0] as readonly [number, number, number])[0];
    const high = (rings.at(-1) as readonly [number, number, number])[0];
    const radius = (y: number, k: 1 | 2): [number, number] => {
      let i = 0;
      while (i < rings.length - 2 && y > (rings[i + 1] as readonly [number, number, number])[0])
        i++;
      const p0 = rings[Math.max(0, i - 1)] as readonly [number, number, number];
      const p1 = rings[i] as readonly [number, number, number];
      const p2 = rings[i + 1] as readonly [number, number, number];
      const p3 = rings[Math.min(rings.length - 1, i + 2)] as readonly [number, number, number];
      const h = p2[0] - p1[0];
      const t = Math.min(1, Math.max(0, (y - p1[0]) / h));
      const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0] || h)) * h;
      const m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0] || h)) * h;
      const t2 = t * t;
      const t3 = t2 * t;
      const r =
        (2 * t3 - 3 * t2 + 1) * p1[k] +
        (t3 - 2 * t2 + t) * m1 +
        (3 * t2 - 2 * t3) * p2[k] +
        (t3 - t2) * m2;
      const slope =
        ((6 * t2 - 6 * t) * p1[k] +
          (3 * t2 - 4 * t + 1) * m1 +
          (6 * t - 6 * t2) * p2[k] +
          (3 * t2 - 2 * t) * m2) /
        h;
      return [Math.max(1e-4, r), slope];
    };
    const reach = Math.max(high - low, ...rings.map((r) => 2 * Math.max(r[1], r[2]))) * 0.75;
    this.#add({
      kind: 4,
      field: (px, py, pz) => {
        const x = px - at.x;
        const y = py - at.y;
        const z = pz - at.z;
        const inside = Math.min(high, Math.max(low, y));
        const [rx, sx] = radius(inside, 1);
        const [rz, sz] = radius(inside, 2);
        const k0 = Math.hypot(x / rx, z / rz);
        const k1 = Math.hypot(x / (rx * rx), z / (rz * rz));
        const side = k1 < 1e-9 ? -Math.min(rx, rz) : (k0 * (k0 - 1)) / k1;
        const steep = Math.max(Math.abs(sx), Math.abs(sz));
        const d = side / Math.sqrt(1 + Math.min(4, steep * steep));
        const cap = Math.max(low - y, y - high);
        return cap > 0 ? Math.hypot(Math.max(0, d), cap) : Math.max(d, cap);
      },
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: at.clone(),
      b: at.clone(),
      ra: 0,
      rb: 0,
      radii: new Vector3(),
      inverse: null,
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone,
      region: options.region,
      center: new Vector3(at.x, at.y + (low + high) / 2, at.z),
      reach,
    });
    return this;
  }

  /**
   * A tube along the curve from `a` to `b` pulled toward `pull` (a quadratic
   * Bézier), as thick as `radius` says at each `t`, between `from` and `to` of
   * its length: arms, legs, sleeves and tails that bend with no kinks.
   */
  curve(
    a: Vector3,
    pull: Vector3,
    b: Vector3,
    radius: (t: number) => number,
    from: number,
    to: number,
    options: ShapeOptions,
  ): this {
    // The curve as c0 + c1 t + c2 t².
    const c1 = pull.clone().sub(a).multiplyScalar(2);
    const c2 = a.clone().addScaledVector(pull, -2).add(b);
    const at = (t: number) =>
      a
        .clone()
        .addScaledVector(c1, t)
        .addScaledVector(c2, t * t);
    const spots = [0, 0.25, 0.5, 0.75, 1].map((f) => from + (to - from) * f);
    const center = at((from + to) / 2);
    this.#add({
      kind: 4,
      field: (px, py, pz) => {
        const x = a.x - px;
        const y = a.y - py;
        const z = a.z - pz;
        const away = (t: number) => {
          const dx = x + t * (c1.x + t * c2.x);
          const dy = y + t * (c1.y + t * c2.y);
          const dz = z + t * (c1.z + t * c2.z);
          return dx * dx + dy * dy + dz * dz;
        };
        let t = spots[0] as number;
        let best = Infinity;
        for (const spot of spots) {
          const d = away(spot);
          if (d < best) {
            best = d;
            t = spot;
          }
        }
        // Newton steps to the closest point on the curve.
        for (let i = 0; i < 3; i++) {
          const dx = x + t * (c1.x + t * c2.x);
          const dy = y + t * (c1.y + t * c2.y);
          const dz = z + t * (c1.z + t * c2.z);
          const vx = c1.x + 2 * t * c2.x;
          const vy = c1.y + 2 * t * c2.y;
          const vz = c1.z + 2 * t * c2.z;
          const slope = dx * vx + dy * vy + dz * vz;
          const bend = vx * vx + vy * vy + vz * vz + 2 * (dx * c2.x + dy * c2.y + dz * c2.z);
          if (bend <= 1e-9) break;
          t = Math.min(to, Math.max(from, t - slope / bend));
        }
        return Math.sqrt(away(t)) - radius(t);
      },
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: at(from),
      b: at(to),
      ra: 0,
      rb: 0,
      radii: new Vector3(),
      inverse: null,
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone2 ?? options.bone,
      region: options.region,
      center,
      reach: Math.max(...spots.map((t) => at(t).distanceTo(center) + radius(t))) * 1.05,
    });
    return this;
  }

  /**
   * Any shape given as a distance function. Without `bounds` it reaches
   * everywhere, which only suits carving (a hairline to trim to, a cut plane).
   */
  field(
    field: Field,
    options: ShapeOptions,
    bounds: { center: Vector3; reach: number } = { center: new Vector3(), reach: Infinity },
  ): this {
    this.#add({
      kind: 4,
      field,
      carve: options.carve ?? false,
      paint: options.paint ?? false,
      a: new Vector3(),
      b: new Vector3(),
      ra: 0,
      rb: 0,
      radii: new Vector3(),
      inverse: null,
      blend: options.blend ?? 0.02,
      bone: options.bone,
      bone2: options.bone,
      region: options.region,
      center: bounds.center.clone(),
      reach: bounds.reach,
    });
    return this;
  }

  /** Adds a whole other sculpt as one shape, so only its outside blends in. */
  merge(other: Sculpt, options: ShapeOptions): this {
    const center = new Vector3();
    const solid = other.#shapes.filter((shape) => !shape.carve);
    for (const shape of solid) center.addScaledVector(shape.center, 1 / solid.length);
    const reach = Math.max(...solid.map((shape) => shape.center.distanceTo(center) + shape.reach));
    return this.field((x, y, z) => other.distance(x, y, z), options, { center, reach });
  }

  #add(shape: Primitive): void {
    shape.blend *= this.#blendScale;
    if (shape.paint) {
      this.#paints.push(shape);
      return;
    }
    this.#shapes.push(shape);
  }

  readonly #paints: Primitive[] = [];

  /** Distance from a point to the blended surface (negative inside). Shapes add or carve in the order they were made. */
  distance(x: number, y: number, z: number): number {
    let d = Infinity;
    for (const shape of this.#shapes) {
      const c = shape.center;
      const nearest = Math.hypot(x - c.x, y - c.y, z - c.z) - shape.reach;
      if (shape.carve) {
        if (nearest > Math.abs(d) + shape.blend) continue;
        d = -smin(-d, distanceTo(shape, x, y, z), shape.blend);
      } else {
        if (nearest > d + shape.blend) continue;
        d = smin(d, distanceTo(shape, x, y, z), shape.blend);
      }
    }
    return d;
  }

  /** The same shape again, to cut or add to without changing this one. */
  copy(): Sculpt {
    const copy = new Sculpt(this.#blendScale);
    copy.#shapes.push(...this.#shapes);
    copy.#paints.push(...this.#paints);
    return copy;
  }

  /** A box that surely holds the whole surface. */
  get bounds(): Box3 {
    const box = new Box3();
    for (const { carve, center, reach, blend } of this.#shapes)
      if (!carve)
        box.union(
          new Box3().setFromCenterAndSize(center, new Vector3().setScalar(2 * (reach + blend))),
        );
    return box;
  }

  /** The markings (`paint` shapes), for cutting them crisply into the mesh (kit/marks.ts). */
  get marks(): Mark[] {
    return this.#paints.map((shape) => ({
      region: shape.region,
      field: (x, y, z) => distanceTo(shape, x, y, z),
    }));
  }

  /**
   * How much each shape owns a point: nearby shapes share it smoothly, over
   * about `soft` meters. Calls `visit(bone, weight)` (a capsule shares its
   * weight between its two bones along its length) and `region(region, weight)`
   * (markings painted with `paint` shapes win inside them).
   */
  influences(
    x: number,
    y: number,
    z: number,
    soft: number,
    bone: (bone: number, weight: number) => void,
    region: (region: number, weight: number) => void,
  ): void {
    let best = Infinity;
    const distances = this.#scratch;
    const shapes = this.#shapes;
    for (let i = 0; i < shapes.length; i++) {
      const shape = shapes[i] as Primitive;
      // What carves away owns nothing: the surface it leaves belongs to the shape it cut.
      distances[i] = shape.carve ? Infinity : distanceTo(shape, x, y, z);
      best = Math.min(best, distances[i] as number);
    }
    for (let i = 0; i < shapes.length; i++) {
      const shape = shapes[i] as Primitive;
      const w = Math.exp(-((distances[i] as number) - best) / soft);
      if (w < 0.01) continue;
      region(shape.region, w);
      if (shape.bone === shape.bone2) {
        bone(shape.bone, w);
        continue;
      }
      const { a, b } = shape;
      const bx = b.x - a.x;
      const by = b.y - a.y;
      const bz = b.z - a.z;
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - a.x) * bx + (y - a.y) * by + (z - a.z) * bz) / (bx * bx + by * by + bz * bz),
        ),
      );
      const f = t * t * (3 - 2 * t);
      bone(shape.bone, w * (1 - f));
      bone(shape.bone2, w * f);
    }
    // Markings: a point inside a paint shape takes its region outright (soft only at the edge).
    // A later marking wins over an earlier one where they overlap.
    let order = 1;
    for (const shape of this.#paints) {
      const d = distanceTo(shape, x, y, z);
      const t = Math.min(1, Math.max(0, 0.5 - d / soft));
      const inside = t * t * (3 - 2 * t);
      if (inside > 0) region(shape.region, inside * 40 * order);
      order *= 4;
    }
  }

  readonly #scratch: number[] = [];

  /**
   * How the mesh follows the skeleton: each vertex moves with the bones of the
   * shapes it's made of (the four strongest), blending over about `soft` meters.
   * With `only`, it follows none but those bones (the first where none reaches).
   */
  skin(bones: number, soft: number, only?: readonly number[]): Skin {
    const weights = new Float64Array(bones);
    const add = (bone: number, w: number) => {
      if (!only || only.includes(bone)) weights[bone] = (weights[bone] as number) + w;
    };
    return (x, y, z) => {
      weights.fill(0);
      this.influences(x, y, z, soft, add, () => {});
      const strongest: [number, number][] = [];
      weights.forEach((weight, bone) => {
        if (weight > 0) strongest.push([bone, weight]);
      });
      strongest.sort((a, b) => b[1] - a[1]);
      if (strongest.length === 0) return [[only?.[0] ?? 0, 1]];
      if (strongest.length > 4) strongest.length = 4;
      const whole = strongest.reduce((sum, [, weight]) => sum + weight, 0);
      return strongest.map(([bone, weight]) => [bone, weight / whole] as const);
    };
  }

  /**
   * Where a ray from `from` along `direction` first meets the surface (for
   * placing eyes and noses on it), or null if it misses within `far` meters.
   */
  hit(from: Vector3, direction: Vector3, far: number): Vector3 | null {
    const p = from.clone();
    let travelled = 0;
    for (let i = 0; i < 200 && travelled < far; i++) {
      const d = this.distance(p.x, p.y, p.z);
      if (d < 1e-4) return p;
      p.addScaledVector(direction, d * 0.8);
      travelled += d * 0.8;
    }
    return null;
  }

  /**
   * Meshes the surface on a grid of `cell` meters (surface nets): smaller
   * cells, more triangles. Vertices are pulled onto the true surface and get
   * smooth normals from it, so light rolls softly while the outline shows
   * gentle facets. `facets` (0 to 1) mixes in the triangles' own normals for
   * firmer, faceted forms. `within` meshes only what lies in that box.
   */
  mesh(cell: number, facets = 0, within?: Box3): BufferGeometry {
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const s of this.#shapes) {
      if (s.carve) continue;
      const pad = s.reach + s.blend + cell * 2;
      min.min(new Vector3(s.center.x - pad, s.center.y - pad, s.center.z - pad));
      max.max(new Vector3(s.center.x + pad, s.center.y + pad, s.center.z + pad));
    }
    if (within) {
      min.max(within.min);
      max.min(within.max);
    }
    const nx = Math.ceil((max.x - min.x) / cell) + 1;
    const ny = Math.ceil((max.y - min.y) / cell) + 1;
    const nz = Math.ceil((max.z - min.z) / cell) + 1;
    const field = new Float32Array(nx * ny * nz);
    const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    // A coarse pass first (every STRIDE cells): points far from the surface
    // take their nearest coarse value (only its sign matters there), and only
    // points near the surface are worked out exactly. Several times faster.
    const STRIDE = 4;
    const cx = Math.ceil((nx - 1) / STRIDE) + 1;
    const cy = Math.ceil((ny - 1) / STRIDE) + 1;
    const cz = Math.ceil((nz - 1) / STRIDE) + 1;
    const coarse = new Float32Array(cx * cy * cz);
    for (let k = 0; k < cz; k++) {
      for (let j = 0; j < cy; j++) {
        for (let i = 0; i < cx; i++) {
          coarse[i + cx * (j + cy * k)] = this.distance(
            min.x + i * STRIDE * cell,
            min.y + j * STRIDE * cell,
            min.z + k * STRIDE * cell,
          );
        }
      }
    }
    // Distances here can stretch a little (squashed ellipsoids, blends): keep a wide margin.
    const far = 1.6 * STRIDE * cell;
    for (let k = 0; k < nz; k++) {
      const ck = Math.min(cz - 1, Math.round(k / STRIDE));
      for (let j = 0; j < ny; j++) {
        const cj = Math.min(cy - 1, Math.round(j / STRIDE));
        for (let i = 0; i < nx; i++) {
          const ci = Math.min(cx - 1, Math.round(i / STRIDE));
          const near = coarse[ci + cx * (cj + cy * ck)] as number;
          field[at(i, j, k)] =
            Math.abs(near) > far
              ? near
              : this.distance(min.x + i * cell, min.y + j * cell, min.z + k * cell);
        }
      }
    }

    // One vertex per cell the surface passes through: the average of where it crosses the cell's edges.
    const cellVertex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const cellAt = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
    const positions: number[] = [];
    const corners = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ] as const;
    const edges = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ] as const;
    const values = new Float64Array(8);
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          let inside = 0;
          for (let c = 0; c < 8; c++) {
            const [di, dj, dk] = corners[c] as readonly [number, number, number];
            const v = field[at(i + di, j + dj, k + dk)] as number;
            values[c] = v;
            if (v < 0) inside++;
          }
          if (inside === 0 || inside === 8) continue;
          let sx = 0;
          let sy = 0;
          let sz = 0;
          let n = 0;
          for (const [e0, e1] of edges) {
            const v0 = values[e0] as number;
            const v1 = values[e1] as number;
            if (v0 < 0 === v1 < 0) continue;
            const t = v0 / (v0 - v1);
            const c0 = corners[e0] as readonly [number, number, number];
            const c1 = corners[e1] as readonly [number, number, number];
            sx += c0[0] + (c1[0] - c0[0]) * t;
            sy += c0[1] + (c1[1] - c0[1]) * t;
            sz += c0[2] + (c1[2] - c0[2]) * t;
            n++;
          }
          cellVertex[cellAt(i, j, k)] = positions.length / 3;
          positions.push(
            min.x + (i + sx / n) * cell,
            min.y + (j + sy / n) * cell,
            min.z + (k + sz / n) * cell,
          );
        }
      }
    }

    // A quad across every grid edge the surface crosses, joining the four cells round it.
    const indices: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      const [p, q1, r, s] = flip ? [a, d, c, b] : [a, b, c, d];
      // Split along the shorter diagonal.
      const d1 = dist2(positions, p, r);
      const d2 = dist2(positions, q1, s);
      if (d1 <= d2) indices.push(p, q1, r, p, r, s);
      else indices.push(p, q1, s, q1, r, s);
    };
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const v = (field[at(i, j, k)] as number) < 0;
          if (i < nx - 1 && v !== (field[at(i + 1, j, k)] as number) < 0) {
            quad(
              cellVertex[cellAt(i, j - 1, k - 1)] as number,
              cellVertex[cellAt(i, j, k - 1)] as number,
              cellVertex[cellAt(i, j, k)] as number,
              cellVertex[cellAt(i, j - 1, k)] as number,
              !v,
            );
          }
          if (j < ny - 1 && v !== (field[at(i, j + 1, k)] as number) < 0) {
            quad(
              cellVertex[cellAt(i - 1, j, k - 1)] as number,
              cellVertex[cellAt(i - 1, j, k)] as number,
              cellVertex[cellAt(i, j, k)] as number,
              cellVertex[cellAt(i, j, k - 1)] as number,
              !v,
            );
          }
          if (k < nz - 1 && v !== (field[at(i, j, k + 1)] as number) < 0) {
            quad(
              cellVertex[cellAt(i - 1, j - 1, k)] as number,
              cellVertex[cellAt(i, j - 1, k)] as number,
              cellVertex[cellAt(i, j, k)] as number,
              cellVertex[cellAt(i - 1, j, k)] as number,
              !v,
            );
          }
        }
      }
    }

    // Pull each vertex onto the true surface, and take its normal from the surface's slope.
    const count = positions.length / 3;
    const out = new Float32Array(positions);
    const normals = new Float32Array(count * 3);
    const h = cell * 0.25;
    for (let v = 0; v < count; v++) {
      let x = out[v * 3] as number;
      let y = out[v * 3 + 1] as number;
      let z = out[v * 3 + 2] as number;
      for (let step = 0; step < 2; step++) {
        // Slope and distance from four samples on a tetrahedron's corners (not seven).
        const a = this.distance(x + h, y - h, z - h);
        const b = this.distance(x - h, y - h, z + h);
        const c = this.distance(x - h, y + h, z - h);
        const e = this.distance(x + h, y + h, z + h);
        const d = (a + b + c + e) / 4;
        const gx = a - b - c + e;
        const gy = -a - b + c + e;
        const gz = -a + b - c + e;
        const g = Math.hypot(gx, gy, gz) || 1;
        // Move at most half a cell, so thin parts keep their shape.
        const move = Math.max(-cell * 0.5, Math.min(cell * 0.5, d));
        x -= (gx / g) * move;
        y -= (gy / g) * move;
        z -= (gz / g) * move;
        if (step === 1) {
          normals[v * 3] = gx / g;
          normals[v * 3 + 1] = gy / g;
          normals[v * 3 + 2] = gz / g;
        }
      }
      out[v * 3] = x;
      out[v * 3 + 1] = y;
      out[v * 3 + 2] = z;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(out, 3));
    geometry.setAttribute("normal", new BufferAttribute(normals, 3));
    geometry.setIndex(indices);
    if (facets > 0) {
      // Mix in the triangles' own normals: firmer, gently faceted forms like a hand-made low-poly model.
      const smooth = normals.slice();
      geometry.computeVertexNormals();
      const faceted = geometry.getAttribute("normal");
      for (let v = 0; v < count; v++) {
        const nx = (smooth[v * 3] as number) * (1 - facets) + faceted.getX(v) * facets;
        const ny = (smooth[v * 3 + 1] as number) * (1 - facets) + faceted.getY(v) * facets;
        const nz = (smooth[v * 3 + 2] as number) * (1 - facets) + faceted.getZ(v) * facets;
        const n = Math.hypot(nx, ny, nz) || 1;
        faceted.setXYZ(v, nx / n, ny / n, nz / n);
      }
    }
    return geometry;
  }

  /**
   * Soft occlusion at a surface point (0 open to 1 enclosed): steps out along
   * the normal and sees how soon other parts of the model are near. Creases
   * (where a leg meets the body, under the chin) come out darker.
   */
  occlusion(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    reach: number,
  ): number {
    let ao = 0;
    let weight = 1;
    for (let i = 1; i <= 5; i++) {
      const t = (reach * i) / 5;
      const d = this.distance(x + nx * t, y + ny * t, z + nz * t);
      ao += (weight * Math.max(0, t - d)) / t;
      weight *= 0.6;
    }
    return Math.min(1, ao * 0.6);
  }
}

function dist2(p: number[], a: number, b: number): number {
  const dx = (p[a * 3] as number) - (p[b * 3] as number);
  const dy = (p[a * 3 + 1] as number) - (p[b * 3 + 1] as number);
  const dz = (p[a * 3 + 2] as number) - (p[b * 3 + 2] as number);
  return dx * dx + dy * dy + dz * dz;
}

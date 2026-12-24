import { BufferGeometry, CatmullRomCurve3, Vector3 } from "three";
import { type Dye, dyeNumber, dyed, dyedSolid } from "../../kit/dye.ts";
import { type Detail, smoothstep } from "../../kit/paint.ts";
import { RigBuilder, type Skin } from "../../kit/rig.ts";
import { Sculpt } from "../../kit/sculpt.ts";
import { PLAIN, SIDES, strip } from "./pet.ts";

/**
 * What dogs and cats wear at the neck: collars and bandanas. Each is fitted to
 * the animal it's for: it starts on a ring round the neck and follows the fur
 * down from there, so it lies the same way on every breed. It moves with the
 * chest, neck and head like the skin under it, but not with the legs, which
 * would tug its edge about.
 */

/** Where a neck is, for fitting things to it. */
export type Neck = {
  body: Sculpt;
  /** How what's worn follows the bones: as the body does, without the legs. */
  skin: Skin;
  /** The middle of the neck where the collar and the bandana's top go. */
  collar: Vector3;
  bandana: Vector3;
  /** The way the neck runs there, toward the head. */
  up: Vector3;
  /** How thick the neck is without its fur (1: short fur), so a big ruff doesn't mean a huge collar. */
  fit: number;
  /** How far the bandana's point hangs down the chest, compared with the neck's thickness. */
  drop: number;
  detail: Detail;
};

/** Something worn, by its slot and style (content/animals/options.ts), marked for dyeing. */
export type Wearables = (slot: string, style: string) => BufferGeometry | null;

const X = new Vector3(1, 0, 0);
const BRASS: Dye = { always: "brass" };

export function wearables(neck: Neck): Wearables {
  const { body, up, detail } = neck;
  /** Straight out of the front of the neck. */
  const front = new Vector3().crossVectors(X, up).normalize();
  /** The way out at an angle round the neck: 0 at the throat, half a turn at the nape. */
  const way = (angle: number) =>
    front.clone().multiplyScalar(Math.cos(angle)).addScaledVector(X, Math.sin(angle));

  /** How far out from `from` the fur is. */
  const fur = (from: Vector3, out: Vector3): number => {
    const p = new Vector3();
    const deep = (t: number) => {
      p.copy(from).addScaledVector(out, t);
      return body.distance(p.x, p.y, p.z);
    };
    let near = 0;
    let far = 0;
    for (let i = 0; i < 400 && deep(far) < 0; i++) {
      near = far;
      far += 0.004;
    }
    for (let i = 0; i < 12; i++) {
      const mid = (near + far) / 2;
      if (deep(mid) < 0) near = mid;
      else far = mid;
    }
    return far;
  };
  /** The size everything is made in: the neck's thickness under the fur. */
  const N = neck.fit * fur(neck.collar, X);

  const depth = (p: Vector3) => body.distance(p.x, p.y, p.z);
  const e = 0.03 * N;
  /** The way straight out of the fur at a spot. */
  const outward = ({ x, y, z }: Vector3) =>
    new Vector3(
      body.distance(x + e, y, z) - body.distance(x - e, y, z),
      body.distance(x, y + e, z) - body.distance(x, y - e, z),
      body.distance(x, y, z + e) - body.distance(x, y, z - e),
    ).normalize();

  /**
   * Spots on the fur `downs` meters (in order) from the ring round the neck at
   * `middle`, going down over the shoulders or the chest from `angle` on it.
   */
  const follow = (middle: Vector3, angle: number, downs: readonly number[]): Vector3[] => {
    const out = way(angle);
    const p = middle.clone().addScaledVector(out, fur(middle, out));
    const step = new Vector3();
    let walked = 0;
    return downs.map((down) => {
      const steps = Math.ceil((down - walked) / (0.09 * N));
      const length = (down - walked) / (steps || 1);
      for (let i = 0; i < steps; i++) {
        const normal = outward(p);
        step.copy(up).negate().addScaledVector(normal, up.dot(normal)).normalize();
        p.addScaledVector(step, length);
        // Back onto the fur, which curves away under the straight step.
        for (let n = 0; n < 2; n++) p.addScaledVector(outward(p), -depth(p));
      }
      walked = down;
      return p.clone();
    });
  };

  /** One spot on the fur, and the way straight out from it. */
  const spot = (middle: Vector3, down: number, angle: number) => {
    const at = follow(middle, angle, [0, down])[1] as Vector3;
    return { at, normal: outward(at) };
  };

  /**
   * A sheet laid round the neck from the ring at `middle`: `around` columns,
   * each `drop(angle)` long, with a row at each of `rows` (0 to 1). It lies on
   * the fur, pulled taut over hollows, `lift` above it.
   */
  const sheet = (
    middle: Vector3,
    around: number,
    rows: readonly number[],
    drop: (angle: number) => number,
    lift: (row: number, angle: number) => number,
  ) => {
    const last = rows.length;
    const angles = Array.from({ length: around }, (_, i) => (i / around) * Math.PI * 2);
    const points = angles.flatMap((angle) =>
      follow(
        middle,
        angle,
        rows.map((row) => row * drop(angle)),
      ),
    );
    for (let pass = 0; pass < 5; pass++) {
      const before = points.map((p) => p.clone());
      const between = new Vector3();
      points.forEach((p, k) => {
        const total = points.length;
        between
          .copy(before[(k + last) % total] as Vector3)
          .add(before[(k - last + total) % total] as Vector3)
          .multiplyScalar(0.5);
        if (depth(between) > depth(p)) p.copy(between);
      });
    }
    const flat = surface(points, around, last);
    const normals = flat.getAttribute("normal");
    const normal = new Vector3();
    points.forEach((p, k) => {
      normal.fromBufferAttribute(normals, k);
      p.addScaledVector(normal, lift(k % last, angles[Math.floor(k / last)] as number));
    });
    return points;
  };

  /** Joins a sheet's points into a smooth surface, all the way round. */
  const surface = (points: readonly Vector3[], around: number, last: number): BufferGeometry => {
    const index: number[] = [];
    for (let i = 0; i < around; i++)
      for (let j = 0; j < last - 1; j++) {
        const a = i * last + j;
        const b = ((i + 1) % around) * last + j;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const geometry = new BufferGeometry().setFromPoints(points as Vector3[]);
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };

  /** Soft shade under the chin and in creases. */
  const shade = (geometry: BufferGeometry) => {
    const p = geometry.getAttribute("position");
    const n = geometry.getAttribute("normal");
    return (i: number) =>
      1 -
      0.3 *
        body.occlusion(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 0.45 * N);
  };

  /** Follows one spot of the fur stiffly, for hard things. */
  const stiff = (at: Vector3): Skin => {
    const all = neck.skin(at.x, at.y, at.z);
    return () => all;
  };

  const cell = N * (0.052 - 0.009 * detail);
  /** The strap's width and thickness, and the bandana's cloth. */
  const wide = 0.27 * N;
  const thick = 0.075 * N;
  const cloth = 0.045 * N;

  function strap(rig: RigBuilder): void {
    const around = 40 + 8 * detail;
    // Across the strap: flat outside, rounded over at both edges, tucked into the fur.
    const profile = [
      [0.0, -0.5],
      [0.0, 0.45],
      [0.05, 0.82],
      [0.14, 1],
      [0.32, 1.1],
      [0.5, 1.13],
      [0.68, 1.1],
      [0.86, 1],
      [0.95, 0.82],
      [1.0, 0.45],
      [1.0, -0.5],
    ] as const;
    const middle = neck.collar.clone().addScaledVector(up, wide / 2);
    const points = sheet(
      middle,
      around,
      profile.map(([down]) => down),
      () => wide,
      (row) => (profile[row]?.[1] ?? 0) * thick,
    );
    const geometry = surface(points, around, profile.length);
    const number = dyeNumber({ layers: [["collar"]] });
    rig.add(
      dyed(geometry, () => number, shade(geometry)),
      neck.skin,
    );

    // A buckle beside the throat.
    const { at, normal } = spot(neck.collar, 0, 1.05);
    const across = new Vector3().crossVectors(up, normal).normalize();
    const along = new Vector3().crossVectors(normal, across);
    const middleAt = at.clone().addScaledVector(normal, 1.05 * thick);
    const buckle = new Sculpt();
    const p = new Vector3();
    buckle.field(
      (x, y, z) => {
        p.set(x, y, z).sub(middleAt);
        const [u, w, d] = [p.dot(across), p.dot(along), p.dot(normal)];
        // A rounded frame, bent round the neck a little.
        const box = (hu: number, hw: number, r: number) => {
          const [a, b] = [Math.abs(u) - hu + r, Math.abs(w) - hw + r];
          return Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(0, Math.max(a, b)) - r;
        };
        const frame = Math.abs(box(0.15 * N, 0.175 * N, 0.06 * N)) - 0.012 * N;
        return Math.hypot(Math.max(0, frame), d + (0.5 * u * u) / N) - 0.03 * N;
      },
      PLAIN,
      { center: middleAt, reach: 0.3 * N },
    );
    rig.add(dyedSolid(buckle.mesh(cell * 0.75), BRASS), stiff(at), true);
  }

  /** A ring on the collar at the throat, and what hangs from it. */
  function hang(rig: RigBuilder, what: string): void {
    const size = what === "bell" ? 0.16 * N : what === "bone" ? 0.19 * N : 0.17 * N;
    const strapEdge = spot(neck.collar, 0.3 * wide, 0);
    const lower = spot(neck.collar, 0.6 * wide + size, 0);
    // Hangs from the strap's lower edge, flat on the chest and clear of a bandana under it.
    const out = lower.normal.clone().setX(0).normalize();
    const down = new Vector3().crossVectors(X, out).normalize();
    if (down.y > 0) down.negate();
    const edge = strapEdge.at.clone().addScaledVector(strapEdge.normal, 1.05 * thick);
    /** From the middle of the charm to where the ring holds it. */
    const tall = what === "bone" ? 0.3 * size : 0.86 * size;
    const r = 0.075 * N;
    const middle = edge.clone().addScaledVector(down, 1.75 * r + tall);
    const clear = (what === "bell" ? 0.95 * size : 0.045 * N) + 2 * cloth;
    middle.addScaledVector(out, Math.max(0, clear - body.distance(middle.x, middle.y, middle.z)));
    const p = new Vector3();
    const place = (x: number, y: number, z: number) => {
      p.set(x, y, z).sub(middle);
      return [p.x, p.dot(down), p.dot(out)] as const;
    };
    const charm = new Sculpt();
    charm.field(
      (x, y, z) => {
        const [u, w, d] = place(x, y, z);
        if (what === "bell") {
          // A round bell with a rim round its middle and a slit below.
          const ball = Math.hypot(u, w, d) - 0.9 * size;
          const rim =
            Math.hypot(Math.hypot(u, d) - 0.9 * size, Math.max(0, Math.abs(w) - 0.05 * size)) -
            0.09 * size;
          const slit = Math.max(
            Math.max(Math.abs(u) - 0.09 * size, 0.28 * size - w),
            0.5 * size - Math.hypot(u, w, d),
          );
          const holes = Math.hypot(u, w - 0.3 * size) - 0.17 * size;
          return Math.max(Math.min(ball, rim), -slit, d > 0 ? -holes : -Infinity);
        }
        let flat: number;
        if (what === "bone") {
          // A bone lying across: a bar with two round knobs at each end.
          const [a, b] = [Math.abs(u), Math.abs(w)];
          flat = Math.min(
            Math.max(b - 0.36 * size, a - 0.9 * size),
            Math.hypot(a - 0.86 * size, b - 0.34 * size) - 0.42 * size,
          );
        } else flat = Math.hypot(u, w) - size;
        const edge = 0.035 * N;
        return Math.hypot(Math.max(0, flat + edge), Math.max(0, Math.abs(d) - 0.01 * N)) - edge;
      },
      PLAIN,
      { center: middle, reach: 1.6 * size },
    );
    rig.add(dyedSolid(charm.mesh(cell * 0.62), BRASS), stiff(strapEdge.at), true);

    // The ring joins the strap's edge and the charm's top.
    const top = middle.clone().addScaledVector(down, -tall);
    const center = edge.clone().lerp(top, 0.5);
    const along = top.sub(edge).normalize();
    const loop = new Sculpt();
    loop.field(
      (x, y, z) => {
        p.set(x, y, z).sub(center);
        // It stands edge-on to the chest, through the hole in the charm.
        const w = p.dot(along);
        const side = p.x;
        const depth = Math.sqrt(Math.max(0, p.lengthSq() - w * w - side * side));
        return Math.hypot(Math.hypot(side, w / 1.25) - r, depth) - 0.024 * N;
      },
      PLAIN,
      { center, reach: 0.15 * N },
    );
    rig.add(dyedSolid(loop.mesh(cell * 0.55), BRASS), stiff(strapEdge.at), true);
  }

  function bandana(dots: boolean): BufferGeometry {
    const rig = new RigBuilder();
    const around = 72 + 12 * detail;
    const band = 0.42 * N;
    /** How far the cloth comes down at an angle: a band all round, and a triangle at the throat. */
    const drop = (angle: number) => {
      const off = Math.min(angle, Math.PI * 2 - angle);
      // Straight edges down to a softly rounded point.
      const t = Math.sqrt(off * off + 0.004) / 1.55;
      return band + neck.drop * N * Math.max(0, 1 - t) ** 1.5;
    };
    // Top to hem on the outside: the rolled top, the cloth, and the hem turned under.
    const steps = 12 + 2 * detail;
    const rows: number[] = [0, 0];
    for (let i = 0; i <= steps; i++) rows.push((i / steps) ** 1.15);
    rows.push(1);
    const roll = 0.16 * N;
    const points = sheet(neck.bandana, around, rows, drop, (row, angle) => {
      if (row === 0) return -0.8 * cloth;
      if (row === rows.length - 1) return -0.4 * cloth;
      if (row === 1) return 0.55 * cloth;
      const down = (rows[row] as number) * drop(angle);
      // Rolled over at the top, flat below, the last bit of the hem rounded.
      const hem = 1 - 0.35 * smoothstep(0.96, 1, rows[row] as number);
      return cloth * hem + 1.1 * cloth * Math.sin(Math.PI * Math.min(1, (down + 0.02 * N) / roll));
    });
    const whole = surface(points, around, rows.length);

    const plain = dyeNumber({ layers: [["bandana"]] });
    rig.add(
      dyed(whole, () => plain, shade(whole)),
      neck.skin,
    );
    if (dots) {
      const last = rows.length;
      const normals = whole.getAttribute("normal");
      /** The cloth's outside at an angle and a height (0 its top, 1 its hem), a hair above it. */
      const onCloth = (angle: number, height: number): Vector3 => {
        const column = (((angle / (Math.PI * 2)) % 1) + 1) % 1;
        const [i, j] = [Math.floor(column * around), rows.findLastIndex((r) => r <= height)];
        const row = Math.min(last - 3, Math.max(1, j));
        const f = column * around - i;
        const top = rows[row] as number;
        const g = (height - top) / ((rows[row + 1] as number) - top || 1);
        const out = new Vector3();
        const normal = new Vector3();
        for (const [di, dj, w] of [
          [0, 0, (1 - f) * (1 - g)],
          [1, 0, f * (1 - g)],
          [0, 1, (1 - f) * g],
          [1, 1, f * g],
        ] as const) {
          const k = ((i + di) % around) * last + row + dj;
          out.addScaledVector(points[k] as Vector3, w);
          normal.add(new Vector3().fromBufferAttribute(normals, k).multiplyScalar(w));
        }
        return out.addScaledVector(normal.normalize(), 0.012 * N);
      };
      // Rows of round dots, every other row shifted by half.
      const white = dyeNumber({ layers: [["dots"]] });
      const columns = Math.round(16 / neck.fit);
      const r = 0.072 * N;
      for (let j = 0; j < 7; j++) {
        for (let i = 0; i < columns; i++) {
          const angle = ((i + (j % 2) / 2) / columns) * Math.PI * 2;
          const down = 0.3 * N + j * 0.27 * N;
          const hem = drop(angle);
          // Whole dots only, well inside the hem.
          if (down > Math.min(hem, drop(angle + 0.1), drop(angle - 0.1)) - 0.13 * N) continue;
          const middle = onCloth(angle, down / hem);
          const wide = onCloth(angle + 0.05, down / drop(angle + 0.05)).distanceTo(middle) / 0.05;
          const tall = onCloth(angle, (down + 0.05 * N) / hem).distanceTo(middle) / (0.05 * N);
          const sides = 14;
          const rim = Array.from({ length: sides }, (_, n) => {
            const turn = (n / sides) * Math.PI * 2;
            const at = angle + (r * Math.sin(turn)) / wide;
            return onCloth(at, (down + (r * Math.cos(turn)) / tall) / drop(at));
          });
          const dot = new BufferGeometry().setFromPoints([middle, ...rim]);
          dot.setIndex(rim.flatMap((_, n) => [0, n + 1, ((n + 1) % sides) + 1]));
          dot.computeVertexNormals();
          rig.add(
            dyed(dot, () => white, shade(dot)),
            neck.skin,
          );
        }
      }
    }

    // Tied at the nape: a knot and two short ends.
    const nape = spot(neck.bandana, 0.22 * N, Math.PI);
    const middle = nape.at.clone().addScaledVector(nape.normal, 2.2 * cloth);
    const knot = new Sculpt();
    knot.ellipsoid(middle, new Vector3(0.13 * N, 0.12 * N, 0.105 * N), { ...PLAIN, blend: 0 });
    for (const side of SIDES) {
      const path = new CatmullRomCurve3(
        [0, 0.33, 0.67, 1].map((t) => {
          const { at, normal } = spot(
            neck.bandana,
            (0.24 + 0.62 * t) * N,
            Math.PI - side * 0.42 * t,
          );
          return at.addScaledVector(
            normal,
            cloth * (2.2 + 1.3 * Math.sin(Math.PI * Math.min(1, 1.2 * t))),
          );
        }),
      ).getPoints(10);
      const first = path[0] as Vector3;
      const end = path[10] as Vector3;
      const run = end.clone().sub(first).normalize();
      const flat = spot(neck.bandana, 0.55 * N, Math.PI - side * 0.21).normal;
      const across = new Vector3().crossVectors(run, flat).normalize();
      knot.field(
        strip(
          path,
          across,
          // Widening from the knot, then cut to a point.
          (t) => N * Math.min(0.05 + 0.11 * smoothstep(0, 0.6, t), 0.015 + 0.55 * (1 - t)),
          () => 0.034 * N,
        ),
        { ...PLAIN, blend: 0.03 * N },
        { center: first.clone().lerp(end, 0.5), reach: 0.6 * N },
      );
    }
    const tied = knot.mesh(cell * 0.7);
    rig.add(
      dyed(tied, () => plain, shade(tied)),
      neck.skin,
    );
    return rig.build().geometry;
  }

  return (slot, style) => {
    if (style === "none") return null;
    if (slot === "bandana") return bandana(style === "dots");
    if (slot !== "collar") return null;
    const rig = new RigBuilder();
    strap(rig);
    if (style !== "plain") hang(rig, style);
    return rig.build().geometry;
  };
}

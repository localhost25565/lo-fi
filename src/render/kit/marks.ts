import { BufferAttribute, BufferGeometry } from "three";

/**
 * Crisp markings: a colored area of a model (a white sock, a shoe's sole, a
 * face mask), given as a distance function, negative inside. The mesh is cut
 * along its edge, so two colors meet in one clean line instead of blurring
 * across triangles, like a hand-made low-poly model.
 */
export type Mark = {
  /** Which area it is (the model decides what each number means). */
  region: number;
  field: (x: number, y: number, z: number) => number;
};

/** The area of a vertex that no marking covers. */
export const UNMARKED = -1;

/**
 * Cuts an indexed mesh along every marking's edge. Returns the new mesh and
 * each vertex's area; vertices on an edge are doubled, one for each side.
 * Where markings overlap, the later one wins; `covers` has every marking that
 * covers a vertex (bit 0 for the first), for models that can leave some out.
 * With `surface` (the distance to the shape that was meshed) the edges are cut
 * right on it, so they are the same whatever the size of the triangles.
 */
export function cutMarks(
  geometry: BufferGeometry,
  marks: readonly Mark[],
  surface?: Mark["field"],
): { geometry: BufferGeometry; regions: Int16Array; covers: Uint32Array } {
  if (!geometry.index) throw new Error("cutMarks needs indexed geometry");
  if (marks.length > 31) throw new Error("cutMarks: too many markings");
  const position = Array.from(geometry.getAttribute("position").array);
  const normal = Array.from(geometry.getAttribute("normal").array);
  let triangles = Array.from(geometry.index.array);
  /** The markings that cover each triangle. Once cut, it lies wholly inside or outside each. */
  let covered = new Array<number>(triangles.length / 3).fill(0);

  marks.forEach(({ field }, bit) => {
    const cover = 2 ** bit;
    const count = position.length / 3;
    const side = new Float64Array(count);
    let inside = 0;
    for (let i = 0; i < count; i++) {
      const d = field(
        position[i * 3] as number,
        position[i * 3 + 1] as number,
        position[i * 3 + 2] as number,
      );
      side[i] = d;
      if (d < 0) inside++;
    }
    if (inside === 0) return;
    /** The new vertex where the marking's edge crosses an edge of the mesh, shared by both triangles. */
    const crossings = new Map<number, number>();
    const cross = (a: number, b: number): number => {
      const low = Math.min(a, b);
      const high = Math.max(a, b);
      const key = low * count + high;
      const known = crossings.get(key);
      if (known !== undefined) return known;
      const between = (values: readonly number[], k: number, t: number) => {
        const from = values[low * 3 + k] as number;
        return from + ((values[high * 3 + k] as number) - from) * t;
      };
      /** The point `t` of the way along, on the true surface if it's known. */
      const point = (t: number): [number, number, number] => {
        let [x, y, z] = [between(position, 0, t), between(position, 1, t), between(position, 2, t)];
        if (!surface) return [x, y, z];
        const [nx, ny, nz] = [between(normal, 0, t), between(normal, 1, t), between(normal, 2, t)];
        const n = Math.hypot(nx, ny, nz) || 1;
        for (let step = 0; step < 2; step++) {
          const d = surface(x, y, z) / n;
          x -= nx * d;
          y -= ny * d;
          z -= nz * d;
        }
        return [x, y, z];
      };
      let from = 0;
      let to = 1;
      let df = side[low] as number;
      let dt = side[high] as number;
      let t = df / (df - dt);
      let at = point(t);
      // Along the curved surface the edge is a little off the straight guess: close in on it.
      for (let step = 0; surface && step < 4; step++) {
        const d = field(...at);
        if (d < 0 === df < 0) {
          from = t;
          df = d;
          dt /= 2;
        } else {
          to = t;
          dt = d;
          df /= 2;
        }
        t = from + ((to - from) * df) / (df - dt || 1);
        at = point(t);
      }
      const id = position.length / 3;
      const turned = [between(normal, 0, t), between(normal, 1, t), between(normal, 2, t)];
      position.push(...at);
      normal.push(...turned);
      crossings.set(key, id);
      return id;
    };
    const next: number[] = [];
    const nextCovered: number[] = [];
    for (let i = 0; i < triangles.length; i += 3) {
      const before = covered[i / 3] as number;
      let a = triangles[i] as number;
      let b = triangles[i + 1] as number;
      let c = triangles[i + 2] as number;
      const ia = (side[a] as number) < 0;
      const ib = (side[b] as number) < 0;
      const ic = (side[c] as number) < 0;
      if (ia === ib && ib === ic) {
        next.push(a, b, c);
        nextCovered.push(before + (ia ? cover : 0));
        continue;
      }
      // Turn the triangle so the corner alone on its side comes first.
      if (ib !== ia && ib !== ic) [a, b, c] = [b, c, a];
      else if (ic !== ia && ic !== ib) [a, b, c] = [c, a, b];
      const ab = cross(a, b);
      const ac = cross(a, c);
      next.push(a, ab, ac, ab, b, c, ab, c, ac);
      const corner = (side[a] as number) < 0;
      const rest = before + (corner ? 0 : cover);
      nextCovered.push(before + (corner ? cover : 0), rest, rest);
    }
    triangles = next;
    covered = nextCovered;
  });

  const ids = new Map<number, number>();
  const outPosition: number[] = [];
  const outNormal: number[] = [];
  const outRegion: number[] = [];
  const outCovers: number[] = [];
  const index: number[] = [];
  const combinations = 2 ** marks.length;
  for (let i = 0; i < triangles.length; i += 3) {
    const covers = covered[i / 3] as number;
    // The last marking that covers it.
    const region = covers === 0 ? UNMARKED : (marks[31 - Math.clz32(covers)] as Mark).region;
    for (let j = 0; j < 3; j++) {
      const v = triangles[i + j] as number;
      const key = v * combinations + covers;
      let id = ids.get(key);
      if (id === undefined) {
        id = outRegion.length;
        ids.set(key, id);
        for (let k = 0; k < 3; k++) {
          outPosition.push(position[v * 3 + k] as number);
          outNormal.push(normal[v * 3 + k] as number);
        }
        outRegion.push(region);
        outCovers.push(covers);
      }
      index.push(id);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(new Float32Array(outPosition), 3));
  out.setAttribute("normal", new BufferAttribute(new Float32Array(outNormal), 3));
  out.setIndex(index);
  return {
    geometry: out,
    regions: new Int16Array(outRegion),
    covers: new Uint32Array(outCovers),
  };
}

/**
 * Drops the triangles buried deeper than `margin` inside another part (a head
 * under its hair): they are never seen. Works on indexed geometry, in place.
 */
export function dropHidden(
  geometry: BufferGeometry,
  inside: (x: number, y: number, z: number) => number,
  margin: number,
): BufferGeometry {
  if (!geometry.index) throw new Error("dropHidden needs indexed geometry");
  const position = geometry.getAttribute("position");
  const buried = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    if (inside(position.getX(i), position.getY(i), position.getZ(i)) < -margin) buried[i] = 1;
  }
  const kept: number[] = [];
  const index = geometry.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] as number;
    const b = index[i + 1] as number;
    const c = index[i + 2] as number;
    if (buried[a] && buried[b] && buried[c]) continue;
    kept.push(a, b, c);
  }
  geometry.setIndex(kept);
  return geometry;
}

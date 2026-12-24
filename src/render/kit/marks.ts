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
 */
export function cutMarks(
  geometry: BufferGeometry,
  marks: readonly Mark[],
): { geometry: BufferGeometry; regions: Int16Array; covers: Uint32Array } {
  if (!geometry.index) throw new Error("cutMarks needs indexed geometry");
  if (marks.length > 31) throw new Error("cutMarks: too many markings");
  const position = Array.from(geometry.getAttribute("position").array);
  const normal = Array.from(geometry.getAttribute("normal").array);
  let triangles = Array.from(geometry.index.array);

  for (const { field } of marks) {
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
    if (inside === 0 || inside === count) continue;
    /** The new vertex where the marking's edge crosses an edge of the mesh, shared by both triangles. */
    const crossings = new Map<number, number>();
    const cross = (a: number, b: number): number => {
      const low = Math.min(a, b);
      const high = Math.max(a, b);
      const key = low * count + high;
      const known = crossings.get(key);
      if (known !== undefined) return known;
      const dl = side[low] as number;
      const t = dl / (dl - (side[high] as number));
      const id = position.length / 3;
      for (let k = 0; k < 3; k++) {
        const p = position[low * 3 + k] as number;
        position.push(p + ((position[high * 3 + k] as number) - p) * t);
        const n = normal[low * 3 + k] as number;
        normal.push(n + ((normal[high * 3 + k] as number) - n) * t);
      }
      crossings.set(key, id);
      return id;
    };
    const next: number[] = [];
    for (let i = 0; i < triangles.length; i += 3) {
      let a = triangles[i] as number;
      let b = triangles[i + 1] as number;
      let c = triangles[i + 2] as number;
      const ia = (side[a] as number) < 0;
      const ib = (side[b] as number) < 0;
      const ic = (side[c] as number) < 0;
      if (ia === ib && ib === ic) {
        next.push(a, b, c);
        continue;
      }
      // Turn the triangle so the corner alone on its side comes first.
      if (ib !== ia && ib !== ic) [a, b, c] = [b, c, a];
      else if (ic !== ia && ic !== ib) [a, b, c] = [c, a, b];
      const ab = cross(a, b);
      const ac = cross(a, c);
      next.push(a, ab, ac, ab, b, c, ab, c, ac);
    }
    triangles = next;
  }

  // Each triangle now lies wholly inside or outside each marking: its middle says which.
  const ids = new Map<number, number>();
  const outPosition: number[] = [];
  const outNormal: number[] = [];
  const outRegion: number[] = [];
  const outCovers: number[] = [];
  const index: number[] = [];
  const combinations = 2 ** marks.length;
  for (let i = 0; i < triangles.length; i += 3) {
    const at = (k: number) => {
      let sum = 0;
      for (let j = 0; j < 3; j++) sum += position[(triangles[i + j] as number) * 3 + k] as number;
      return sum / 3;
    };
    const x = at(0);
    const y = at(1);
    const z = at(2);
    let region = UNMARKED;
    let covers = 0;
    marks.forEach((mark, bit) => {
      if (mark.field(x, y, z) >= 0) return;
      region = mark.region;
      covers += 2 ** bit;
    });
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

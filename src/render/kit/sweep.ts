import { BufferAttribute, BufferGeometry, Vector3 } from "three";

/** One cross-section of a swept shape: its center and its radii across (rx) and up (ry). */
export type Section = { x: number; y: number; z: number; rx: number; ry: number };

const KEYS = ["x", "y", "z", "rx", "ry"] as const;

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Smooths a few control sections into a gentle curve (Catmull-Rom on every
 * number), adding `steps` sections between each pair. Few controls in, a soft
 * body out.
 */
export function smoothSections(controls: readonly Section[], steps: number): Section[] {
  if (controls.length < 2 || steps < 1) return controls.map((s) => ({ ...s }));
  const out: Section[] = [];
  for (let i = 0; i < controls.length - 1; i++) {
    const p0 = controls[Math.max(0, i - 1)] as Section;
    const p1 = controls[i] as Section;
    const p2 = controls[i + 1] as Section;
    const p3 = controls[Math.min(controls.length - 1, i + 2)] as Section;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const section = { x: 0, y: 0, z: 0, rx: 0, ry: 0 };
      for (const key of KEYS) section[key] = catmullRom(p0[key], p1[key], p2[key], p3[key], t);
      section.rx = Math.max(0, section.rx);
      section.ry = Math.max(0, section.ry);
      out.push(section);
    }
  }
  out.push({ ...(controls.at(-1) as Section) });
  return out;
}

const up = new Vector3();
const tangent = new Vector3();
const across = new Vector3();
const upward = new Vector3();
const a = new Vector3();
const b = new Vector3();

/**
 * Sweeps elliptical cross-sections along a path into a closed, smooth-shaded
 * tube: the base of lofted bodies, necks, legs and tails. `radial` is the number
 * of sides (few sides: the outline shows facets, the surface stays soft).
 * `reference` is the "up" used to orient sections (pick one not along the path).
 */
export function sweep(
  sections: readonly Section[],
  radial: number,
  reference = new Vector3(0, 1, 0),
): BufferGeometry {
  const rings = sections.length;
  const positions = new Float32Array((rings * radial + 2) * 3);
  for (let i = 0; i < rings; i++) {
    const s = sections[i] as Section;
    const prev = sections[Math.max(0, i - 1)] as Section;
    const next = sections[Math.min(rings - 1, i + 1)] as Section;
    tangent.set(next.x - prev.x, next.y - prev.y, next.z - prev.z).normalize();
    up.copy(reference);
    across.crossVectors(up, tangent);
    if (across.lengthSq() < 1e-8) across.set(1, 0, 0);
    across.normalize();
    upward.crossVectors(tangent, across).normalize();
    for (let j = 0; j < radial; j++) {
      const angle = (j / radial) * Math.PI * 2;
      a.copy(across).multiplyScalar(Math.cos(angle) * s.rx);
      b.copy(upward).multiplyScalar(Math.sin(angle) * s.ry);
      const k = (i * radial + j) * 3;
      positions[k] = s.x + a.x + b.x;
      positions[k + 1] = s.y + a.y + b.y;
      positions[k + 2] = s.z + a.z + b.z;
    }
  }
  const start = rings * radial;
  const end = start + 1;
  const first = sections[0] as Section;
  const last = sections[rings - 1] as Section;
  positions.set([first.x, first.y, first.z, last.x, last.y, last.z], start * 3);

  const indices: number[] = [];
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const p = i * radial + j;
      const q = i * radial + ((j + 1) % radial);
      const r = p + radial;
      const t = q + radial;
      indices.push(p, q, r, q, t, r);
    }
  }
  const lastRing = (rings - 1) * radial;
  for (let j = 0; j < radial; j++) {
    const n = (j + 1) % radial;
    indices.push(start, n, j);
    indices.push(end, lastRing + j, lastRing + n);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A tube through points with a radius at each point (tails, legs, crest feathers). */
export function tube(
  points: readonly { x: number; y: number; z: number }[],
  radii: readonly number[],
  radial: number,
  reference?: Vector3,
): BufferGeometry {
  return sweep(
    points.map((p, i) => ({ x: p.x, y: p.y, z: p.z, rx: radii[i] ?? 0, ry: radii[i] ?? 0 })),
    radial,
    reference,
  );
}

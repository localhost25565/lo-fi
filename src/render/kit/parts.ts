import {
  type BufferGeometry,
  ConeGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  Shape,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Detail } from "./paint.ts";
import { paintSolid } from "./paint.ts";

/**
 * A thin flat part with a little thickness (ears, fins, wings, tails): an outline
 * in the x-y plane, extruded `thickness` along z and centered on z = 0.
 */
export function flatPart(
  outline: readonly [number, number][],
  thickness: number,
  curveSegments = 2,
): BufferGeometry {
  const shape = new Shape();
  const [first, ...rest] = outline;
  if (!first) throw new Error("flatPart: empty outline");
  shape.moveTo(first[0], first[1]);
  for (const [x, y] of rest) shape.lineTo(x, y);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments,
  });
  geometry.translate(0, 0, -thickness / 2);
  geometry.deleteAttribute("uv");
  return geometry;
}

/** A soft ball (heads, paws, cheeks): smooth shading, few facets on low detail. */
export function ball(radius: number, detail: Detail): BufferGeometry {
  const geometry = new IcosahedronGeometry(radius, 1 + detail);
  geometry.deleteAttribute("uv");
  return geometry;
}

/**
 * A glossy bead eye with a colored iris, a dark pupil and a small highlight.
 * Looks along +z. Its parts all go in the glossy group.
 */
export function beadEye(radius: number, iris: number, detail: Detail): BufferGeometry {
  const segments = 6 + detail * 3;
  const eyeball = paintSolid(new SphereGeometry(radius, segments, segments - 2), iris);
  const pupil = paintSolid(new SphereGeometry(radius * 0.62, segments, segments - 2), 0x1d1a1a);
  pupil.translate(0, 0, radius * 0.48);
  const shine = paintSolid(new SphereGeometry(radius * 0.22, 5, 4), 0xffffff);
  shine.translate(radius * 0.32, radius * 0.38, radius * 0.78);
  for (const g of [eyeball, pupil, shine]) g.deleteAttribute("uv");
  const merged = mergeGeometries([eyeball, pupil, shine]);
  if (!merged) throw new Error("beadEye: could not merge");
  return merged;
}

/** A cone pointing along +z (beaks). */
export function cone(radius: number, length: number, sides: number): BufferGeometry {
  const geometry = new ConeGeometry(radius, length, sides, 1);
  geometry.rotateX(Math.PI / 2);
  geometry.deleteAttribute("uv");
  return geometry;
}

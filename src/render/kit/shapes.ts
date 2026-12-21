import {
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Random } from "../../sim/random.ts";
import { palette } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import { paintGradient, varyFaces } from "./paint.ts";

type Detail = QualitySettings["detail"];

/**
 * A chunky, bevelled box like a vinyl toy or a cushion ("rounded toy-like items").
 * Sits on y = 0. Smooth shading, more bevel segments on higher detail.
 */
export function roundedBox(
  width: number,
  height: number,
  depth: number,
  radius: number,
  detail: Detail,
  colors: { bottom: number; top: number },
): BufferGeometry {
  const geometry = new RoundedBoxGeometry(width, height, depth, 2 + detail * 2, radius);
  geometry.translate(0, height / 2, 0);
  return paintGradient(geometry, { ...colors, contactShade: 0.25, contactHeight: height * 0.4 });
}

/**
 * A rock with broad flat facets ("chunky faceted nature"). Sits on y = 0.
 * The seeded random shapes it, so the same seed gives the same rock.
 */
export function rock(size: number, detail: Detail, random: Random): BufferGeometry {
  const geometry = new IcosahedronGeometry(size, detail > 1 ? 1 : 0);
  // The icosahedron is non-indexed: move every copy of a corner by the same amount.
  const offsets = new Map<string, number>();
  const position = geometry.getAttribute("position");
  const corner = new Vector3();
  for (let i = 0; i < position.count; i++) {
    corner.fromBufferAttribute(position, i);
    const key = `${corner.x.toFixed(4)},${corner.y.toFixed(4)},${corner.z.toFixed(4)}`;
    let scale = offsets.get(key);
    if (scale === undefined) {
      scale = random.range(0.8, 1.15);
      offsets.set(key, scale);
    }
    corner.multiplyScalar(scale);
    corner.y *= 0.65;
    position.setXYZ(i, corner.x, corner.y, corner.z);
  }
  geometry.computeBoundingBox();
  geometry.translate(0, -(geometry.boundingBox?.min.y ?? 0) - size * 0.12, 0);
  geometry.computeVertexNormals();
  paintGradient(geometry, {
    bottom: palette.rockDeep,
    top: palette.rock,
    contactShade: 0.3,
    contactHeight: size * 0.4,
  });
  return varyFaces(geometry, 0.05, () => random.next());
}

/** A pine tree as stacked chunky tiers on a short trunk. Sits on y = 0. */
export function pineTree(height: number, detail: Detail, random: Random): BufferGeometry {
  const sides = 6 + detail;
  const trunkHeight = height * 0.18;
  const trunk = new CylinderGeometry(height * 0.05, height * 0.07, trunkHeight, sides, 1);
  trunk.translate(0, trunkHeight / 2, 0);
  const parts: BufferGeometry[] = [
    paintGradient(trunk.toNonIndexed(), {
      bottom: palette.bark,
      top: palette.bark,
      contactShade: 0.3,
    }),
  ];
  const tiers = 3;
  let base = trunkHeight * 0.8;
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / tiers;
    const radius = height * (0.32 - t * 0.09);
    const tierHeight = height * (0.38 - t * 0.06);
    const cone = new ConeGeometry(radius, tierHeight, sides, 1).toNonIndexed();
    cone.rotateY(random.range(0, Math.PI));
    cone.translate(0, base + tierHeight / 2, 0);
    paintGradient(cone, { bottom: palette.leafDeep, top: palette.leaf });
    parts.push(varyFaces(cone, 0.04, () => random.next()));
    base += tierHeight * 0.55;
  }
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("pineTree: could not merge tiers");
  merged.computeVertexNormals();
  return merged;
}

/** A bush as a simple rounded blob, slightly squashed. Sits on y = 0. */
export function bush(size: number, detail: Detail, random: Random): BufferGeometry {
  const geometry = new IcosahedronGeometry(size, 1 + detail);
  geometry.scale(1, 0.75, 1);
  geometry.translate(0, size * 0.6, 0);
  paintGradient(geometry, {
    bottom: palette.leafDeep,
    top: palette.grass,
    contactShade: 0.25,
    contactHeight: size * 0.5,
  });
  return varyFaces(geometry, 0.03, () => random.next());
}

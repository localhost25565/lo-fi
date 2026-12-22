import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Random } from "../../sim/random.ts";
import { palette } from "../palette.ts";
import { type Detail, paintGradient, varyFaces } from "./paint.ts";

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
  const geometry = new RoundedBoxGeometry(width, height, depth, 1 + detail, radius);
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
  varyFaces(geometry, 0.05, () => random.next());
  // Moss: a soft bright cap on the faces that look up.
  const normal = geometry.getAttribute("normal");
  const color = geometry.getAttribute("color");
  const moss = new Color(palette.moss);
  const tint = new Color();
  for (let i = 0; i < position.count; i += 3) {
    const up = (normal.getY(i) + normal.getY(i + 1) + normal.getY(i + 2)) / 3;
    if (up < 0.72) continue;
    for (let k = i; k < i + 3; k++) {
      tint.fromBufferAttribute(color, k).lerp(moss, 0.85);
      color.setXYZ(k, tint.r, tint.g, tint.b);
    }
  }
  return geometry;
}

/**
 * A pine tree as stacked tiers on a short trunk. Each tier droops at its rim
 * into soft points, like a stylized branch skirt. Sits on y = 0.
 */
export function pineTree(height: number, detail: Detail, random: Random): BufferGeometry {
  const sides = 7 + detail * 2;
  const trunkHeight = height * 0.18;
  const trunk = new CylinderGeometry(height * 0.05, height * 0.07, trunkHeight, 6 + detail, 1);
  trunk.translate(0, trunkHeight / 2, 0);
  const parts: BufferGeometry[] = [
    paintGradient(trunk.toNonIndexed(), {
      bottom: palette.bark,
      top: palette.bark,
      contactShade: 0.3,
    }),
  ];
  const tiers = 4;
  let base = trunkHeight * 0.7;
  const corner = new Vector3();
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / tiers;
    const radius = height * (0.33 - t * 0.075);
    const tierHeight = height * (0.32 - t * 0.04);
    // A cone with a drooping rim: an extra ring just above the rim, and the rim
    // pulled down between the points so each tier reads as a soft skirt.
    const cone = new ConeGeometry(radius, tierHeight, sides, 2).toNonIndexed();
    const position = cone.getAttribute("position");
    const twist = random.range(0, Math.PI);
    for (let i = 0; i < position.count; i++) {
      corner.fromBufferAttribute(position, i);
      const rim = corner.y < -tierHeight / 2 + 1e-4;
      if (rim) {
        const angle = Math.atan2(corner.z, corner.x) + twist;
        const point = 0.5 + 0.5 * Math.cos(angle * sides);
        corner.y -= tierHeight * (0.12 + 0.1 * (1 - point));
        corner
          .multiplyScalar(1)
          .setX(corner.x * (0.92 + 0.12 * point))
          .setZ(corner.z * (0.92 + 0.12 * point));
      } else if (Math.abs(corner.y) < 1e-4) {
        // The middle ring bulges out a little: a fuller, rounder tier.
        corner.x *= 1.12;
        corner.z *= 1.12;
      }
      position.setXYZ(i, corner.x, corner.y, corner.z);
    }
    cone.rotateY(twist);
    cone.translate(0, base + tierHeight / 2, 0);
    paintGradient(cone, { bottom: palette.leafDeep, top: palette.leaf });
    parts.push(varyFaces(cone, 0.035, () => random.next()));
    base += tierHeight * 0.52;
  }
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("pineTree: could not merge tiers");
  merged.computeVertexNormals();
  return merged;
}

/**
 * A bush as a cluster of soft rounded blobs, with a few berries on higher
 * settings. Sits on y = 0.
 */
export function bush(size: number, detail: Detail, random: Random): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const lumps = 3 + (detail > 0 ? 1 : 0);
  for (let i = 0; i < lumps; i++) {
    const angle = (i / lumps) * Math.PI * 2 + random.range(0, 1);
    const r = size * (i === 0 ? 0.85 : random.range(0.55, 0.7));
    const lump = new IcosahedronGeometry(r, detail > 1 ? 2 : 1);
    lump.scale(1, 0.82, 1);
    const out = i === 0 ? 0 : size * 0.45;
    lump.translate(Math.cos(angle) * out, r * 0.72, Math.sin(angle) * out);
    parts.push(lump);
  }
  const blob = mergeGeometries(parts);
  if (!blob) throw new Error("bush: could not merge lumps");
  paintGradient(blob, {
    bottom: palette.leafDeep,
    top: palette.grass,
    contactShade: 0.25,
    contactHeight: size * 0.5,
  });
  varyFaces(blob, 0.03, () => random.next());
  if (detail === 0) return blob;
  // Berries: small bright beads dotted on the upper side.
  const berries: BufferGeometry[] = [blob];
  const count = 4 + detail * 2;
  for (let i = 0; i < count; i++) {
    const angle = random.range(0, Math.PI * 2);
    const up = random.range(0.25, 0.85);
    const berry = new IcosahedronGeometry(size * 0.07, 0);
    const reach = size * 0.95 * Math.sqrt(1 - up * up);
    berry.translate(Math.cos(angle) * reach, size * (0.55 + 0.55 * up), Math.sin(angle) * reach);
    berries.push(paintGradient(berry, { bottom: palette.berry, top: palette.berry }));
  }
  const merged = mergeGeometries(berries);
  if (!merged) throw new Error("bush: could not merge berries");
  return merged;
}

import { BufferAttribute, BufferGeometry, Color } from "three";

export type GradientPaint = {
  /** Color at the lowest point of the shape. */
  bottom: number;
  /** Color at the highest point. */
  top: number;
  /**
   * How much to darken vertices close to y = 0, where the shape meets the ground
   * (0 = none, 0.3 = 30% darker at the very bottom). Baked once, not live.
   */
  contactShade?: number;
  /** Height over which the contact shade fades out. */
  contactHeight?: number;
};

const low = new Color();
const high = new Color();
const mixed = new Color();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Paints a bottom-to-top color gradient into the geometry's vertex colors, with
 * gentle darkening where it meets the ground. Colors are stored in linear space,
 * as three.js expects for vertex colors.
 */
export function paintGradient<T extends BufferGeometry>(geometry: T, paint: GradientPaint): T {
  const position = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const minY = box ? box.min.y : 0;
  const height = box ? Math.max(1e-6, box.max.y - minY) : 1;
  const shade = paint.contactShade ?? 0;
  const contactHeight = paint.contactHeight ?? 0.35;

  low.setHex(paint.bottom);
  high.setHex(paint.top);
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    mixed.lerpColors(low, high, smoothstep(0, 1, (y - minY) / height));
    if (shade > 0) mixed.multiplyScalar(1 - shade * (1 - smoothstep(0, contactHeight, y)));
    colors[i * 3] = mixed.r;
    colors[i * 3 + 1] = mixed.g;
    colors[i * 3 + 2] = mixed.b;
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Lightens or darkens each triangle a little (`amount` 0.04 = ±4%), so broad
 * facets on nature read as gently different tones. Needs non-indexed geometry.
 * `variation` returns a number in [0, 1) per face (pass a seeded random).
 */
export function varyFaces<T extends BufferGeometry>(
  geometry: T,
  amount: number,
  variation: () => number,
): T {
  const color = geometry.getAttribute("color");
  if (geometry.index) throw new Error("varyFaces needs non-indexed geometry");
  for (let face = 0; face < color.count; face += 3) {
    const factor = 1 + amount * (variation() * 2 - 1);
    for (let v = face; v < face + 3; v++) {
      color.setXYZ(v, color.getX(v) * factor, color.getY(v) * factor, color.getZ(v) * factor);
    }
  }
  color.needsUpdate = true;
  return geometry;
}

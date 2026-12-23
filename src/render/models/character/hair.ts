import type { Detail } from "../../kit/paint.ts";
import { type Field, Sculpt } from "../../kit/sculpt.ts";
import { smoothSections, sweep } from "../../kit/sweep.ts";
import { BODY, type Bones, FRONT, type Part, SIDES, TINT, sculpted, tinted, v } from "./part.ts";

/**
 * Hair: chunky, smooth volumes like modeled clay, one shape per style. A style
 * is a cap around the head, whatever volume it adds, and a hairline: how low
 * the hair comes at each angle round the head. Cutting along the hairline
 * leaves a clean, thick edge.
 */

const C = BODY.head;
const CELL = [0.024, 0.0165, 0.0105] as const;
const O = { bone: 0, region: TINT.hair };

/** Where a hat's rim sits: hair above it is tucked inside. */
export const HAT_LINE = C.y + 0.08;

/** The cap of hair, `thick` meters over the head. */
function cap(hair: Sculpt, thick: number): void {
  hair.ellipsoid(v(0, C.y + 0.03, -0.012), v(0.182 + thick, 0.186 + thick, 0.178 + thick), O);
}

/** A hairline point: [degrees round the head, height, whether the line turns a corner here]. */
type LinePoint = readonly [number, number, true?];

/**
 * Cuts the hair off along a hairline: points of [degrees round the head from
 * the front (the character's left is above 0), height from the middle of the
 * head]. One smooth curve runs through them, never dipping past a point.
 */
function hairline(hair: Sculpt, points: readonly LinePoint[], soft = 0.02): void {
  const last = points.length - 1;
  const point = (i: number) => points[i] as LinePoint;
  const rise = points.slice(1).map(([a, h], i) => (h - point(i)[1]) / (a - point(i)[0]));
  // The curve's slope on each side of a point: level where the line turns back.
  const slope = points.map(([, , corner], i): [number, number] => {
    const before = rise[Math.max(0, i - 1)] as number;
    const after = rise[Math.min(last - 1, i)] as number;
    if (corner) return [before, after];
    const m = before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    return [m, m];
  });
  const line: Field = (x, y, z) => {
    const angle = (Math.atan2(x, z + 0.012) * 180) / Math.PI;
    let i = 0;
    while (i < last - 1 && angle > point(i + 1)[0]) i++;
    const [a0, h0] = point(i);
    const [a1, h1] = point(i + 1);
    const w = a1 - a0;
    const t = Math.min(1, Math.max(0, (angle - a0) / w));
    const m0 = (slope[i] as [number, number])[1] * w;
    const m1 = (slope[i + 1] as [number, number])[0] * w;
    const t2 = t * t;
    const t3 = t2 * t;
    const height =
      (2 * t3 - 3 * t2 + 1) * h0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * h1 + (t3 - t2) * m1;
    // How steeply the line runs here, so the cut stays an even distance.
    const along =
      ((6 * t2 - 6 * t) * h0 +
        (3 * t2 - 4 * t + 1) * m0 +
        (6 * t - 6 * t2) * h1 +
        (3 * t2 - 2 * t) * m1) /
      w;
    const steep = (along * 180) / Math.PI / Math.max(0.05, Math.hypot(x, z));
    return (y - C.y - height) / Math.sqrt(1 + steep * steep);
  };
  hair.field(line, { ...O, carve: true, blend: soft });
}

/** The same hairline on both sides, given from the front (0) to the back (180). */
function evenLine(half: readonly LinePoint[]): LinePoint[] {
  return [
    ...half.map(([a, h, corner]): LinePoint => [-a, h, corner]).reverse(),
    ...half.filter(([a]) => a > 0),
  ];
}

function ears(hair: Sculpt): void {
  for (const s of SIDES) {
    hair.ellipsoid(v(s * 0.212, C.y - 0.07, -0.002), v(0.052, 0.066, 0.05), {
      ...O,
      carve: true,
      blend: 0.012,
    });
  }
}

/** A thin parting running back from the forehead at `x`. */
function parting(hair: Sculpt, x: number): void {
  const at = (angle: number) =>
    v(
      x * (1 - angle * 0.35),
      C.y + 0.03 + Math.sin(angle) * 0.222,
      -0.012 + Math.cos(angle) * 0.214,
    );
  let last = at(0.42);
  for (let i = 1; i <= 5; i++) {
    const next = at(0.42 + i * 0.2);
    hair.capsule(last, 0.007, next, i === 5 ? 0.002 : 0.007, { ...O, carve: true, blend: 0.02 });
    last = next;
  }
}

/** A soft swoop of hair across the forehead, rising to the character's left. */
function swoop(hair: Sculpt, lift: number): void {
  hair.ellipsoid(v(0.018, C.y + 0.15 + lift, 0.075), v(0.158, 0.062, 0.118), {
    ...O,
    blend: 0.05,
    rotation: [0.22, 0, 0.13],
  });
}

type HairStyle = (hair: Sculpt) => void;

const STYLES: Record<string, HairStyle> = {
  short(hair) {
    cap(hair, 0.022);
    swoop(hair, 0.012);
    hair.ellipsoid(v(0.125, C.y + 0.168, 0.085), v(0.056, 0.044, 0.056), {
      ...O,
      blend: 0.045,
      rotation: [0, 0, 0.5],
    });
    hairline(hair, [
      [-180, -0.16],
      [-116, -0.14],
      [-86, -0.07],
      [-66, -0.075],
      [-50, 0.05],
      [0, 0.07],
      [47, 0.092],
      [64, -0.075],
      [86, -0.07],
      [116, -0.14],
      [180, -0.16],
    ]);
    ears(hair);
  },

  buzz(hair) {
    cap(hair, 0.01);
    hairline(
      hair,
      evenLine([
        [0, 0.118],
        [38, 0.108],
        [60, 0.04],
        [70, -0.02],
        [92, -0.03],
        [116, -0.12],
        [180, -0.14],
      ]),
      0.01,
    );
    ears(hair);
  },

  curly(hair) {
    cap(hair, 0.016);
    hairline(
      hair,
      evenLine([
        [0, 0.11],
        [42, 0.09],
        [64, -0.03],
        [92, -0.04],
        [116, -0.13],
        [180, -0.15],
      ]),
    );
    // Big round curls piled on top, smaller ones down the sides and back.
    const curl = (theta: number, phi: number, r: number) => {
      hair.ellipsoid(
        v(
          Math.sin(theta) * Math.sin(phi) * 0.186,
          C.y + 0.034 + Math.cos(theta) * 0.196,
          -0.01 + Math.sin(theta) * Math.cos(phi) * 0.184,
        ),
        v(r, r * 0.92, r),
        { ...O, blend: 0.024 },
      );
    };
    curl(0.1, 0.4, 0.078);
    for (let k = 0; k < 5; k++) curl(0.62, (k / 5) * Math.PI * 2 + 0.32, 0.076);
    for (let k = 0; k < 8; k++) {
      const phi = (k / 8) * Math.PI * 2 + 0.38;
      curl(Math.cos(phi) > 0.4 ? 0.98 : 1.12, phi, 0.064);
    }
    for (let k = 0; k < 6; k++) curl(1.55, Math.PI * (0.58 + (0.84 * k) / 5), 0.056);
    for (let k = 0; k < 4; k++) curl(1.94, Math.PI * (0.72 + (0.56 * k) / 3), 0.046);
    ears(hair);
  },

  bob(hair) {
    cap(hair, 0.026);
    swoop(hair, 0);
    // Full sides to the jaw, turned in under at the ends.
    hair.ellipsoid(v(0, C.y - 0.05, -0.05), v(0.226, 0.15, 0.176), { ...O, blend: 0.06 });
    hairline(
      hair,
      [
        [-180, -0.165],
        [-84, -0.175],
        [-66, -0.05],
        [-48, 0.07],
        [0, 0.1],
        [46, 0.115],
        [64, -0.05],
        [84, -0.175],
        [180, -0.165],
      ],
      0.03,
    );
    ears(hair);
  },

  ponytail(hair) {
    cap(hair, 0.016);
    swoop(hair, -0.008);
    hairline(hair, [
      [-180, -0.15],
      [-116, -0.13],
      [-88, -0.03],
      [-68, -0.03],
      [-48, 0.08],
      [0, 0.105],
      [46, 0.118],
      [64, -0.03],
      [88, -0.03],
      [116, -0.13],
      [180, -0.15],
    ]);
    ears(hair);
    const tail = [
      [v(0, C.y + 0.12, -0.2), 0.034],
      [v(0, C.y + 0.09, -0.258), 0.052],
      [v(0, C.y - 0.03, -0.284), 0.058],
      [v(0, C.y - 0.15, -0.262), 0.042],
      [v(0, C.y - 0.225, -0.228), 0.014],
    ] as const;
    for (let i = 0; i < tail.length - 1; i++) {
      const [a, ra] = tail[i] as (typeof tail)[number];
      const [b, rb] = tail[i + 1] as (typeof tail)[number];
      hair.capsule(a, ra, b, rb, { ...O, blend: 0.03 });
    }
  },

  bun(hair) {
    cap(hair, 0.018);
    swoop(hair, -0.012);
    hairline(hair, [
      [-180, -0.15],
      [-116, -0.13],
      [-88, -0.03],
      [-68, -0.045],
      [-50, 0.06],
      [0, 0.1],
      [46, 0.118],
      [64, -0.045],
      [88, -0.03],
      [116, -0.13],
      [180, -0.15],
    ]);
    ears(hair);
    hair.ellipsoid(v(0, C.y + 0.272, -0.045), v(0.08, 0.066, 0.078), { ...O, blend: 0.01 });
  },

  long(hair) {
    cap(hair, 0.026);
    // One smooth curtain down behind the shoulders, its ends turned under.
    hair.loft(
      v(0, C.y, -0.066),
      [
        [-0.395, 0.105, 0.03],
        [-0.375, 0.17, 0.062],
        [-0.33, 0.202, 0.08],
        [-0.22, 0.211, 0.09],
        [-0.1, 0.209, 0.106],
        [0.02, 0.196, 0.118],
        [0.1, 0.16, 0.1],
        [0.17, 0.1, 0.06],
      ],
      { ...O, blend: 0.05 },
    );
    hairline(
      hair,
      evenLine([
        [0, 0.142, true],
        [26, 0.088],
        [50, 0.022],
        [70, -0.05],
        [88, -0.09],
        [101, -0.7],
        [180, -0.7],
      ]),
      0.016,
    );
    ears(hair);
    parting(hair, 0);
  },
};

/** A style's shape; tucked in above the rim when a hat is on. */
export function hairShape(style: string, underHat: boolean): Sculpt {
  const hair = new Sculpt();
  (STYLES[style] ?? (STYLES.short as HairStyle))(hair);
  if (underHat) hair.field((_x, y) => HAT_LINE + 0.01 - y, { ...O, carve: true, blend: 0 });
  return hair;
}

export function hairParts(
  hair: Sculpt,
  style: string,
  underHat: boolean,
  bones: Bones,
  detail: Detail,
): Part[] {
  const parts: Part[] = [
    {
      // Close-cropped hair is thin, so it needs a finer mesh.
      geometry: sculpted(hair, (CELL[detail] ?? 0.02) * (style === "buzz" ? 0.72 : 1), TINT.hair),
      skin: bones.head,
      self: ["hair"],
    },
  ];
  // The band that holds a ponytail or a bun.
  const band =
    style === "ponytail" && !underHat
      ? { at: v(0, C.y + 0.118, -0.206), axis: v(0, 0.35, -1), r: 0.034 }
      : style === "bun" && !underHat
        ? { at: v(0, C.y + 0.221, -0.04), axis: v(0, 1, -0.12), r: 0.054 }
        : null;
  if (band) {
    const axis = band.axis.normalize();
    const ring = [-1, -0.6, 0, 0.6, 1].map((t) => {
      const p = band.at.clone().addScaledVector(axis, t * 0.014);
      const r = band.r + 0.011 * Math.sqrt(1 - t * t * 0.8);
      return { x: p.x, y: p.y, z: p.z, rx: r, ry: r };
    });
    parts.push({
      geometry: tinted(
        sweep(smoothSections(ring, 1), 12 + detail * 4, style === "bun" ? FRONT : v(0, 1, 0)),
        TINT.hairTie,
      ),
      skin: bones.head,
    });
  }
  return parts;
}

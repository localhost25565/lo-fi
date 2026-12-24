import { SphereGeometry, type Vector3 } from "three";
import { dropHidden } from "../../kit/marks.ts";
import { type Detail, smoothstep } from "../../kit/paint.ts";
import { Sculpt } from "../../kit/sculpt.ts";
import { smoothSections, tube } from "../../kit/sweep.ts";
import { BODY, type Bones, FRONT, type Part, SIDES, TINT, tinted, v } from "./part.ts";

/**
 * The head: a big soft egg with round cheeks, small ears and a button nose,
 * and a face kept very simple: two oval black eyes, brows and a small smile.
 */

const C = BODY.head;
/** Grid cell per detail level. */
const CELL = [0.024, 0.0175, 0.012] as const;
const NONE = { bone: 0, region: 0 };

/** Eye height and how far each sits from the middle. */
const EYE = { x: 0.075, y: C.y - 0.027, rx: 0.0205, ry: 0.0325 };

/** The tip of the nose. */
const NOSE = v(0, C.y - 0.093, 0.194);

/** The head's shape, made once: hair, hats and glasses are fitted to it. */
export const headShape: Sculpt = (() => {
  const head = new Sculpt();
  head.ellipsoid(v(0, C.y + 0.022, -0.006), v(0.18, 0.188, 0.176), NONE);
  // Cheeks and jaw: full, and a little forward.
  head.ellipsoid(v(0, C.y - 0.068, 0.014), v(0.17, 0.138, 0.152), { ...NONE, blend: 0.07 });
  head.ellipsoid(v(0, C.y - 0.14, 0.044), v(0.1, 0.06, 0.084), { ...NONE, blend: 0.07 });
  for (const s of SIDES) {
    const ear = { ...NONE, rotation: [0, s * 0.35, -s * 0.12] as [number, number, number] };
    head.ellipsoid(v(s * 0.19, C.y - 0.07, -0.008), v(0.036, 0.054, 0.031), {
      ...ear,
      blend: 0.012,
    });
    head.ellipsoid(v(s * 0.213, C.y - 0.068, 0.021), v(0.015, 0.029, 0.013), {
      ...ear,
      blend: 0.01,
      carve: true,
    });
  }
  head.ellipsoid(v(0, C.y - 0.093, 0.168), v(0.021, 0.019, 0.024), { ...NONE, blend: 0.014 });
  head.capsule(v(0, 0.92, -0.01), 0.043, v(0, 1.07, -0.006), 0.044, { ...NONE, blend: 0.025 });
  return head;
})();

/** The point on the face straight behind (x, y), pushed out by `lift`. */
export function onFace(x: number, y: number, lift = 0): Vector3 {
  const from = v(x, y, 0.4);
  const at = headShape.hit(from, v(0, 0, -1), 0.6) ?? v(x, y, 0.15);
  at.z += lift;
  return at;
}

/** A soft line drawn on the face through (x, y) points, thinning to round ends: brows and the smile. */
function line(points: [number, number][], thick: number, detail: Detail, lift: number) {
  const smooth = smoothSections(
    points.map(([x, y]) => ({ x, y, z: 0, rx: 0, ry: 0 })),
    2 + detail,
  );
  const last = smooth.length - 1;
  const path: Vector3[] = [];
  const radii: number[] = [];
  smooth.forEach((p, i) => {
    // Extra rings close to the ends round them off.
    const spots =
      i === 0 ? [0, 0.12, 0.4] : i === last ? [0] : i === last - 1 ? [0, 0.6, 0.88] : [0];
    const next = smooth[Math.min(last, i + 1)] as { x: number; y: number };
    for (const f of spots) {
      const t = ((i + f) / last) * 2 - 1;
      path.push(onFace(p.x + (next.x - p.x) * f, p.y + (next.y - p.y) * f, lift));
      radii.push(thick * Math.max(0.05, (1 - Math.abs(t) ** 6) ** 0.5));
    }
  });
  return tube(path, radii, 6 + detail * 2, FRONT);
}

export function headParts(
  bones: Bones,
  detail: Detail,
  hidden: (x: number, y: number, z: number) => number,
): Part[] {
  const blushAt = SIDES.map((s) => onFace(s * 0.115, C.y - 0.1));
  const parts: Part[] = [
    {
      geometry: tinted(dropHidden(headShape.mesh(CELL[detail] ?? 0.02), hidden, 0.012), TINT.skin),
      skin: (_x, y) => {
        const t = smoothstep(0.93, 1.01, y);
        return [
          [bones.head, t],
          [bones.spine, 1 - t],
        ];
      },
      self: ["head"],
      blush: (p) => {
        let most = 0;
        for (const at of blushAt)
          most = Math.max(most, 1 - smoothstep(0.008, 0.058, p.distanceTo(at)));
        // Ears and the tip of the nose are a touch warmer too.
        const ear = smoothstep(0.186, 0.212, Math.abs(p.x)) * 0.5;
        const nose = (1 - smoothstep(0.004, 0.024, p.distanceTo(NOSE))) * 0.25;
        return Math.max(most * 0.6, ear, nose);
      },
    },
  ];

  const segments = 10 + detail * 4;
  for (const s of SIDES) {
    // Eyes: glossy black ovals lying on the face.
    const at = onFace(s * EYE.x, EYE.y);
    const eye = new SphereGeometry(1, segments, segments - 2);
    eye.scale(EYE.rx, EYE.ry, 0.0105);
    eye.rotateY(s * 0.36);
    eye.rotateX(-0.03);
    eye.translate(at.x, at.y, at.z);
    parts.push({ geometry: tinted(eye, TINT.eye), skin: bones.eyes, glossy: true });

    // Brows: short soft arcs in the hair's color.
    const y = EYE.y + 0.057;
    parts.push({
      geometry: tinted(
        line(
          [
            [s * (EYE.x - 0.031), y - 0.003],
            [s * (EYE.x - 0.012), y + 0.0055],
            [s * (EYE.x + 0.011), y + 0.0055],
            [s * (EYE.x + 0.033), y - 0.006],
          ],
          0.0082,
          detail,
          0.0005,
        ),
        TINT.brow,
      ),
      skin: bones.head,
    });
  }

  // A small smile, turned up at the corners.
  const smile: [number, number][] = [];
  for (const t of [-1, -0.5, 0, 0.5, 1]) smile.push([t * 0.043, C.y - 0.155 + 0.02 * t * t]);
  parts.push({
    geometry: tinted(line(smile, 0.0046, detail, 0.0005), TINT.mouth),
    skin: bones.head,
  });
  return parts;
}

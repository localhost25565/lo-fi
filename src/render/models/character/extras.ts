import { SphereGeometry, TorusGeometry, Vector3 } from "three";
import type { Detail } from "../../kit/paint.ts";
import { Sculpt } from "../../kit/sculpt.ts";
import { smoothSections, tube } from "../../kit/sweep.ts";
import { HAT_LINE } from "./hair.ts";
import { onFace } from "./head.ts";
import { BODY, type Bones, type Part, SIDES, TINT, sculpted, tinted, v } from "./part.ts";

/** Hats and glasses: extras over the hair and face. Each is optional (the style "none"). */

const C = BODY.head;
const CELL = [0.022, 0.0165, 0.011] as const;
const O = { bone: 0, region: TINT.hat };

/** The hat's shape, or null for a bare head. */
export function hatShape(style: string): Sculpt | null {
  const hat = new Sculpt();
  if (style === "cap") {
    // A deep round crown, low on the forehead.
    hat.ellipsoid(v(0, HAT_LINE + 0.012, -0.012), v(0.212, 0.196, 0.21), O);
    hat.box(v(0, HAT_LINE - 0.262, 0), v(0.4, 0.25, 0.4), 0.004, {
      ...O,
      carve: true,
      blend: 0.014,
    });
    // The peak: a thick rounded tongue out over the eyes, its sides curving down.
    const from = v(0, HAT_LINE + 0.002, 0.115);
    hat.field(
      (x, y, z) => {
        const dx = x / 0.158;
        const dz = (z - from.z) / 0.172;
        const flat = Math.hypot(dx, dz);
        const rim = (flat - 1) * 0.15;
        const height = y - (from.y - 0.1 * (z - from.z) - 1.15 * x * x);
        const round = 0.0095;
        return Math.hypot(Math.max(0, rim + round), Math.max(0, Math.abs(height))) - round;
      },
      { ...O, blend: 0.012 },
      { center: from, reach: 0.2 },
    );
    hat.ellipsoid(v(0, HAT_LINE + 0.207, -0.012), v(0.02, 0.011, 0.02), { ...O, blend: 0.004 });
    return hat;
  }
  if (style === "beanie") {
    hat.ellipsoid(v(0, HAT_LINE + 0.03, -0.014), v(0.205, 0.215, 0.202), O);
    hat.box(v(0, HAT_LINE - 0.262, 0), v(0.4, 0.25, 0.4), 0.004, {
      ...O,
      carve: true,
      blend: 0.012,
    });
    return hat;
  }
  return null;
}

export function hatParts(hat: Sculpt, style: string, bones: Bones, detail: Detail): Part[] {
  const parts: Part[] = [
    {
      geometry: sculpted(hat, CELL[detail] ?? 0.0185, TINT.hat),
      skin: bones.head,
      self: ["hat"],
    },
  ];
  const segments = 8 + detail * 3;
  if (style === "cap") {
    // A small paw print on the front.
    const badge = (x: number, y: number, rx: number, ry: number) => {
      const from = v(x, HAT_LINE + 0.092 + y, 0.5);
      const at = hat.hit(from, v(0, 0, -1), 0.6) ?? from;
      const dot = new SphereGeometry(1, segments, segments - 2);
      dot.scale(rx, ry, 0.0045);
      dot.rotateX(-0.42);
      dot.rotateY(at.x * 4.5);
      dot.translate(at.x, at.y, at.z);
      parts.push({ geometry: tinted(dot, TINT.badge), skin: bones.head });
    };
    badge(0, -0.01, 0.0185, 0.0155);
    badge(-0.0245, 0.0095, 0.0072, 0.0092);
    badge(-0.009, 0.0205, 0.0076, 0.0098);
    badge(0.009, 0.0205, 0.0076, 0.0098);
    badge(0.0245, 0.0095, 0.0072, 0.0092);
  } else {
    // A thick turned-up cuff and a pompom.
    const cuff = new TorusGeometry(1, 0.155, 8 + detail * 3, 26 + detail * 10);
    cuff.rotateX(Math.PI / 2);
    cuff.scale(0.19, 0.23, 0.187);
    cuff.translate(0, HAT_LINE + 0.022, -0.012);
    parts.push({ geometry: tinted(cuff, TINT.hatTrim), skin: bones.head, self: ["hat"] });
    const pompom = new Sculpt();
    const top = v(0, HAT_LINE + 0.268, -0.016);
    pompom.ellipsoid(top, v(0.046, 0.044, 0.046), O);
    for (let i = 0; i < 12; i++) {
      const y = 1 - (2 * (i + 0.5)) / 12;
      const a = i * 2.4;
      const r = Math.sqrt(1 - y * y);
      const at = v(Math.cos(a) * r, y, Math.sin(a) * r)
        .multiplyScalar(0.034)
        .add(top);
      pompom.ellipsoid(at, v(0.02, 0.02, 0.02), { ...O, blend: 0.006 });
    }
    parts.push({
      geometry: sculpted(pompom, (CELL[detail] ?? 0.0185) * 0.7, TINT.hatTrim),
      skin: bones.head,
    });
  }
  return parts;
}

export function glassesParts(style: string, bones: Bones, detail: Detail): Part[] {
  if (style === "none") return [];
  const parts: Part[] = [];
  const add = (geometry: Parameters<typeof tinted>[0]) =>
    parts.push({ geometry: tinted(geometry, TINT.glasses), skin: bones.head, glossy: true });
  /** A smooth thin wire through points. */
  const wire = (points: readonly Vector3[]) => {
    const path = smoothSections(
      points.map((p) => ({ x: p.x, y: p.y, z: p.z, rx: 0, ry: 0 })),
      5,
    ).map((p) => v(p.x, p.y, p.z));
    add(
      tube(
        path,
        path.map(() => 0.0045),
        6 + detail,
        v(0, 1, 0),
      ),
    );
  };
  const y = C.y - 0.03;
  const x = 0.08;
  const r = 0.053;
  const front = onFace(x, y).z + 0.018;
  const round = style === "round";
  const inner: Vector3[] = [];
  for (const s of SIDES) {
    const turn = s * 0.24;
    const points: Vector3[] = [];
    const steps = 20 + detail * 8;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      // Round, or a soft square: the same loop with its corners pushed out.
      const power = round ? 1 : 0.55;
      const c = Math.cos(a);
      const d = Math.sin(a);
      const p = v(
        Math.sign(c) * Math.abs(c) ** power * r,
        Math.sign(d) * Math.abs(d) ** power * r * (round ? 1 : 0.82),
        0,
      );
      p.applyAxisAngle(v(0, 1, 0), turn).add(v(s * x, y, front));
      points.push(p);
    }
    add(
      tube(
        points,
        points.map(() => 0.0048),
        6 + detail,
        v(0, 0, 1),
      ),
    );
    inner.push(v(s * (x - r + 0.001), y + 0.008, front + 0.0115));
    // The arm, back to the ear.
    wire([
      v(s * (x + r * 0.97), y + 0.008, front - 0.0112),
      v(s * 0.166, y + 0.012, 0.112),
      v(s * 0.193, y + 0.011, 0.04),
      v(s * 0.2, y - 0.004, -0.03),
    ]);
  }
  const [a, b] = inner as [Vector3, Vector3];
  const middle = a
    .clone()
    .lerp(b, 0.5)
    .add(v(0, 0.005, 0.004));
  wire([a, middle, b]);
  return parts;
}

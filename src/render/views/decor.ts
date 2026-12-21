import {
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import type { DecorSpec } from "../../sim/habitats/habitat.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintGradient, paintSolid, varyFaces } from "../kit/paint.ts";
import { bush, pineTree, rock, roundedBox } from "../kit/shapes.ts";
import { tube } from "../kit/sweep.ts";
import { palette } from "../palette.ts";

/**
 * Simple placeholder decor, built in code in the "rounded toy-like items" and
 * "chunky faceted nature" looks. Build mode and real items come later: for now
 * each habitat preset lists item ids and where they sit. Sizes in meters.
 */

export type DecorContext = { detail: Detail; random: Random; water: boolean; height: number };
export type DecorParts = { smooth: BufferGeometry[]; faceted: BufferGeometry[] };

function cylinder(
  top: number,
  bottom: number,
  height: number,
  sides: number,
  colors: { bottom: number; top: number },
): BufferGeometry {
  const geometry = new CylinderGeometry(top, bottom, height, sides, 1);
  geometry.translate(0, height / 2, 0);
  return paintGradient(geometry, { ...colors, contactShade: 0.2, contactHeight: height * 0.4 });
}

function solid(color: number): { bottom: number; top: number } {
  return { bottom: color, top: color };
}

function bowl(
  radius: number,
  height: number,
  outside: number,
  inside: number,
  detail: Detail,
): BufferGeometry[] {
  const sides = 10 + detail * 4;
  const rim = cylinder(radius, radius * 0.85, height, sides, { bottom: outside, top: outside });
  const fill = cylinder(
    radius * 0.82,
    radius * 0.82,
    height * 0.25,
    sides,
    solid(inside),
  ).translate(0, height * 0.72, 0);
  return [rim, fill];
}

/** Aquatic plant: a clump of tall leaves; on land, a potted plant. */
function plant(context: DecorContext, size: number): DecorParts {
  const { detail, random, water } = context;
  const leaves: BufferGeometry[] = [];
  const count = water ? 7 : 6;
  for (let i = 0; i < count; i++) {
    const height = size * random.range(0.65, 1.1);
    const leaf = new ConeGeometry(size * 0.09, height, 4 + detail, 1).toNonIndexed();
    leaf.translate(0, height / 2, 0);
    leaf.rotateZ(random.range(-0.35, 0.35));
    leaf.rotateY(random.range(0, Math.PI * 2));
    leaf.translate(random.range(-0.12, 0.12) * size, 0, random.range(-0.12, 0.12) * size);
    paintGradient(leaf, { bottom: palette.leafDeep, top: water ? palette.moss : palette.leaf });
    leaves.push(varyFaces(leaf, 0.05, () => random.next()));
  }
  if (water) return { smooth: [], faceted: leaves };
  const lift = size * 0.32;
  for (const leaf of leaves) leaf.translate(0, lift * 0.85, 0);
  return {
    smooth: [
      cylinder(size * 0.2, size * 0.14, lift, 10 + detail * 2, {
        bottom: palette.coral,
        top: palette.peach,
      }),
    ],
    faceted: leaves,
  };
}

/** Builds one decor piece, placed and turned as its spec says. */
export function buildDecor(spec: DecorSpec, context: DecorContext): DecorParts {
  const { detail, random } = context;
  const s = spec.scale ?? 1;
  let parts: DecorParts = { smooth: [], faceted: [] };
  const smooth = (...geometries: BufferGeometry[]) => parts.smooth.push(...geometries);
  const faceted = (...geometries: BufferGeometry[]) => parts.faceted.push(...geometries);

  switch (spec.item) {
    case "dogHouse": {
      smooth(
        roundedBox(1.2, 0.8, 1.1, 0.07, detail, { bottom: palette.butter, top: palette.cream }),
      );
      // Two roof halves sloping down from one ridge: each half's inner top edge sits on the ridge.
      const length = 0.82;
      const thickness = 0.08;
      const pitch = 0.62;
      const ridge = 1.32;
      for (const side of [-1, 1]) {
        const roof = roundedBox(length, thickness, 1.25, 0.03, detail, solid(palette.coral));
        const angle = -side * pitch;
        roof.rotateZ(angle);
        // Where the inner top edge (x = -side × length / 2, y = thickness) ends up after turning.
        const ix = (-side * length) / 2;
        const x = ix * Math.cos(angle) - thickness * Math.sin(angle);
        const y = ix * Math.sin(angle) + thickness * Math.cos(angle);
        roof.translate(-x, ridge - y, 0);
        smooth(roof);
      }
      // Gable walls under the roof: a triangular prism from the top of the walls to the ridge.
      const half = 0.6;
      const radius = (2 * half) / Math.sqrt(3);
      const gable = new CylinderGeometry(radius, radius, 1.08, 3, 1).toNonIndexed();
      gable.rotateX(-Math.PI / 2);
      const rise = ridge - 0.06 - 0.8;
      gable.scale(1, rise / (1.5 * radius), 1);
      gable.translate(0, 0.8 + (radius / 2) * (rise / (1.5 * radius)), 0);
      smooth(paintGradient(gable, { bottom: palette.cream, top: palette.cream }));
      smooth(
        roundedBox(0.44, 0.52, 0.04, 0.04, detail, solid(palette.ink)).translate(0, 0.04, 0.54),
      );
      break;
    }
    case "waterBowl":
      smooth(...bowl(0.2, 0.09, palette.sky, palette.water, detail));
      break;
    case "seedDish":
      smooth(...bowl(0.06, 0.035, palette.butter, palette.seed, detail));
      break;
    case "waterDish":
      smooth(...bowl(0.06, 0.035, palette.sky, palette.water, detail));
      break;
    case "tree":
      faceted(pineTree(3.6, detail, random));
      break;
    case "bush":
      faceted(bush(0.7, detail, random));
      break;
    case "rock":
      faceted(rock(0.5, detail, random));
      break;
    case "ball": {
      const ball = new IcosahedronGeometry(0.12, 1 + detail);
      ball.translate(0, 0.12, 0);
      smooth(paintGradient(ball, { bottom: palette.coral, top: palette.butter }));
      break;
    }
    case "catBed":
      smooth(
        roundedBox(0.75, 0.2, 0.6, 0.09, detail, { bottom: palette.fabric, top: palette.sky }),
        roundedBox(0.58, 0.08, 0.44, 0.04, detail, solid(palette.cream)).translate(0, 0.14, 0),
      );
      break;
    case "catTree":
      smooth(
        roundedBox(0.75, 0.08, 0.75, 0.03, detail, solid(palette.cream)),
        cylinder(0.08, 0.08, 1.25, 8 + detail * 2, { bottom: palette.sand, top: palette.butter }),
        cylinder(0.07, 0.07, 0.7, 8 + detail * 2, solid(palette.sand)).translate(0.22, 0, 0.2),
        roundedBox(0.6, 0.08, 0.5, 0.03, detail, solid(palette.cream)).translate(0.12, 0.7, 0.1),
        roundedBox(0.6, 0.14, 0.55, 0.06, detail, {
          bottom: palette.cream,
          top: palette.lilac,
        }).translate(0, 1.25, 0),
      );
      break;
    case "litterBox":
      smooth(
        roundedBox(0.62, 0.18, 0.46, 0.05, detail, { bottom: palette.mint, top: palette.mint }),
        roundedBox(0.52, 0.04, 0.36, 0.02, detail, solid(palette.litter)).translate(0, 0.12, 0),
      );
      break;
    case "rug":
      smooth(roundedBox(2.6, 0.02, 1.8, 0.01, detail, solid(palette.rose)));
      break;
    case "window":
      smooth(
        roundedBox(1.4, 1, 0.06, 0.03, detail, solid(palette.cream)).translate(0, -0.5, 0),
        roundedBox(1.22, 0.82, 0.07, 0.01, detail, {
          bottom: palette.sky,
          top: palette.skyDay,
        }).translate(0, -0.41, 0),
        roundedBox(0.05, 0.82, 0.08, 0.01, detail, solid(palette.cream)).translate(0, -0.41, 0),
      );
      break;
    case "plant":
      parts = plant(context, 0.8);
      break;
    case "swing": {
      // Hangs from the cage roof: a ring and a little perch.
      const ring = new TorusGeometry(0.1, 0.006, 5, 10 + detail * 4);
      ring.translate(0, -0.1, 0);
      smooth(paintSolid(ring, palette.steel));
      const bar = new CylinderGeometry(0.008, 0.008, 0.2, 6);
      bar.rotateZ(Math.PI / 2);
      bar.translate(0, -0.19, 0);
      smooth(paintSolid(bar, palette.bark));
      break;
    }
    case "ladder": {
      for (const side of [-1, 1]) {
        const rail = new CylinderGeometry(0.008, 0.008, 0.7, 5);
        rail.translate(side * 0.05, 0.35, 0);
        rail.rotateX(0.25);
        smooth(paintSolid(rail, palette.bark));
      }
      for (let i = 1; i < 7; i++) {
        const rung = new CylinderGeometry(0.006, 0.006, 0.1, 5);
        rung.rotateZ(Math.PI / 2);
        rung.translate(0, i * 0.1, 0);
        rung.rotateX(0.25);
        smooth(paintSolid(rung, palette.butter));
      }
      break;
    }
    case "heater": {
      const h = context.height * 0.6;
      smooth(
        cylinder(0.01, 0.01, h, 8, { bottom: palette.steel, top: palette.glass }),
        cylinder(0.012, 0.012, 0.02, 8, solid(palette.ink)).translate(0, h, 0),
      );
      break;
    }
    case "filter": {
      // Hangs from the rim: its top sits at the top of the tank whatever its scale.
      const h = context.height * 0.5;
      const top = context.height / s;
      smooth(
        roundedBox(h * 0.4, h, h * 0.3, h * 0.06, detail, {
          bottom: palette.steel,
          top: palette.ink,
        }).translate(0, top - h * 0.95, 0),
      );
      break;
    }
    case "driftwood": {
      const points = [
        new Vector3(-0.3, 0.02, 0),
        new Vector3(-0.1, 0.06, 0.03),
        new Vector3(0.1, 0.1, -0.02),
        new Vector3(0.25, 0.2, 0.02),
      ];
      const wood = tube(points, [0.035, 0.03, 0.025, 0.008], 6 + detail).toNonIndexed();
      paintGradient(wood, { bottom: palette.bark, top: palette.peach });
      faceted(varyFaces(wood, 0.06, () => random.next()));
      break;
    }
    default:
      throw new Error(`unknown decor item ${spec.item}`);
  }

  const all = [...parts.smooth, ...parts.faceted];
  for (const geometry of all) {
    if (geometry.getAttribute("uv")) geometry.deleteAttribute("uv");
    geometry.scale(s, s, s);
    geometry.rotateY(spec.turn ?? 0);
    geometry.translate(spec.x, spec.y ?? 0, spec.z);
  }
  return parts;
}

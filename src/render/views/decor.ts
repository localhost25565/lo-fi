import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import type { ItemData } from "../../sim/build/item.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintGradient, paintSolid, paintVertices, varyFaces } from "../kit/paint.ts";
import { bush, pineTree, rock, roundedBox } from "../kit/shapes.ts";
import { tube } from "../kit/sweep.ts";
import { palette } from "../palette.ts";

/**
 * Items' models, built in code in the "rounded toy-like items" and "chunky
 * faceted nature" looks. Each is built at the origin, unturned, in meters:
 * the habitat view places, turns and merges them. Parts that move (a ball, a
 * swing) come separately, around their pivot.
 */

export type DecorContext = {
  detail: Detail;
  random: Random;
  water: boolean;
  /** Height from where the item sits to the top of the habitat (a tank filter hangs from the rim). */
  headroom: number;
};
export type DecorParts = { smooth: BufferGeometry[]; faceted: BufferGeometry[] };
/** An item's model: still parts, and parts that move with its physics body (around the origin). */
export type ItemParts = DecorParts & { moving: DecorParts };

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

/** A post wrapped in sisal rope: fine light and dark stripes, darker at the foot. Sits on y = 0. */
function sisal(radius: number, height: number, detail: Detail): BufferGeometry {
  // One row of vertices per turn of rope, colored light and dark in turn (non-indexed, so rows don't blend).
  const turns = Math.max(4, Math.round(height / (detail > 0 ? 0.035 : 0.06)));
  const post = new CylinderGeometry(
    radius,
    radius,
    height,
    10 + detail * 4,
    turns,
    true,
  ).toNonIndexed();
  post.translate(0, height / 2, 0);
  const step = height / turns;
  const position = post.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const light = new Color(palette.butter);
  const dark = new Color(palette.sand);
  const out = new Color();
  for (let i = 0; i < position.count; i += 3) {
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    out.copy(Math.floor(y / step) % 2 === 0 ? light : dark);
    out.multiplyScalar(1 - 0.2 * Math.max(0, 1 - y / 0.15));
    for (let k = i; k < i + 3; k++) out.toArray(colors, k * 3);
  }
  post.setAttribute("color", new BufferAttribute(colors, 3));
  return post;
}

/** A puffy rounded bolster running round the edge of a bed, `width` by `depth`. */
function bolster(
  width: number,
  depth: number,
  thickness: number,
  detail: Detail,
  color: number,
): BufferGeometry {
  const ring = new TorusGeometry(
    0.5,
    thickness / Math.min(width, depth),
    6 + detail * 2,
    16 + detail * 8,
  );
  ring.deleteAttribute("uv");
  ring.rotateX(Math.PI / 2);
  ring.scale(width - thickness, 1, depth - thickness);
  // Scaling the ring flattened the tube's height: give it back.
  const position = ring.getAttribute("position");
  for (let i = 0; i < position.count; i++)
    position.setY(i, position.getY(i) * Math.min(width, depth) * 1.1);
  ring.computeVertexNormals();
  ring.translate(0, thickness * 1.1, 0);
  return paintGradient(ring, {
    bottom: color,
    top: new Color(color).lerp(new Color(0xffffff), 0.2).getHex(),
    contactShade: 0.2,
  });
}

/**
 * A chunky pet bowl: a flared body with a thick rolled rim (like a soft
 * vinyl toy), a little lighter on the rim, and its food or water inside.
 */
function bowl(
  radius: number,
  height: number,
  outside: number,
  inside: number,
  detail: Detail,
): BufferGeometry[] {
  const sides = 14 + detail * 6;
  const lip = height * 0.22;
  // Profile from the base's center out and up to the rim, then rolled over and down inside.
  const profile: Vector2[] = [];
  profile.push(new Vector2(0.001, 0));
  profile.push(new Vector2(radius * 0.78, 0));
  profile.push(new Vector2(radius * 0.84, height * 0.08));
  profile.push(new Vector2(radius - lip, height - lip));
  const roll = 4 + detail * 2;
  for (let k = 0; k <= roll; k++) {
    const a = Math.PI * (1 - k / roll);
    profile.push(new Vector2(radius - lip + Math.cos(a) * -lip, height - lip + Math.sin(a) * lip));
  }
  profile.push(new Vector2(radius - 2 * lip, height * 0.55));
  profile.push(new Vector2(0.001, height * 0.5));
  const body = new LatheGeometry(profile, sides);
  body.deleteAttribute("uv");
  const rimColor = new Color(outside).lerp(new Color(0xffffff), 0.25);
  const base = new Color(outside);
  paintVertices(body, (p, out) => {
    out.copy(base).lerp(rimColor, Math.max(0, (p.y - (height - 2 * lip)) / (2 * lip)));
    // A soft contact shadow where it meets the floor.
    out.multiplyScalar(1 - 0.2 * Math.max(0, 1 - p.y / (height * 0.3)));
  });
  const fill = cylinder(
    radius - 2 * lip,
    radius - 2 * lip,
    height * 0.12,
    sides,
    solid(inside),
  ).translate(0, height * 0.56, 0);
  return [body, fill];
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

/** Builds an item's model from its data (its own model, or a shared one by `model`). */
export function buildItem(data: ItemData, context: DecorContext): ItemParts {
  const { detail, random } = context;
  const s = data.scale ?? 1;
  const size = data.size;
  let parts: DecorParts = { smooth: [], faceted: [] };
  const moving: DecorParts = { smooth: [], faceted: [] };
  const smooth = (...geometries: BufferGeometry[]) => parts.smooth.push(...geometries);
  const faceted = (...geometries: BufferGeometry[]) => parts.faceted.push(...geometries);
  const swinging = (...geometries: BufferGeometry[]) => moving.smooth.push(...geometries);

  switch (data.model ?? data.id) {
    case "dogHouse": {
      smooth(
        // A chunky plinth, then the walls.
        roundedBox(1.3, 0.1, 1.2, 0.045, detail, solid(palette.peach)),
        roundedBox(1.2, 0.72, 1.1, 0.08, detail, {
          bottom: palette.butter,
          top: palette.cream,
        }).translate(0, 0.08, 0),
      );
      // Two roof halves sloping down from one ridge: each half's inner top edge sits on the ridge.
      const length = 0.82;
      const thickness = 0.12;
      const pitch = 0.62;
      const ridge = 1.32;
      for (const side of [-1, 1]) {
        const roof = roundedBox(length, thickness, 1.32, 0.05, detail, solid(palette.coral));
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
      // A rounded ridge cap along the top of the roof.
      const cap = new CylinderGeometry(0.065, 0.065, 1.28, 8 + detail * 4, 1);
      cap.rotateX(Math.PI / 2);
      cap.translate(0, ridge + 0.03, 0);
      smooth(paintSolid(cap, palette.coral));
      // An arched doorway with a soft cream frame.
      const doorWidth = 0.42;
      const doorHeight = 0.36;
      const arch = new CylinderGeometry(
        doorWidth / 2,
        doorWidth / 2,
        0.04,
        12 + detail * 6,
        1,
        false,
        0,
        Math.PI,
      );
      arch.rotateX(Math.PI / 2);
      arch.rotateZ(Math.PI / 2);
      arch.translate(0, 0.1 + doorHeight, 0.56);
      smooth(
        roundedBox(
          doorWidth + 0.1,
          doorHeight + 0.05,
          0.05,
          0.025,
          detail,
          solid(palette.cream),
        ).translate(0, 0.08, 0.545),
        roundedBox(doorWidth, doorHeight, 0.05, 0.01, detail, solid(palette.ink)).translate(
          0,
          0.1,
          0.56,
        ),
        paintSolid(arch, palette.ink),
      );
      // A paw print above the door.
      const pad = new CylinderGeometry(0.045, 0.045, 0.02, 10 + detail * 4);
      pad.rotateX(Math.PI / 2);
      pad.scale(1.15, 0.9, 1);
      pad.translate(0, 0.78, 0.56);
      smooth(paintSolid(pad, palette.coral));
      for (const [x, y] of [
        [-0.06, 0.85],
        [-0.022, 0.875],
        [0.022, 0.875],
        [0.06, 0.85],
      ] as const) {
        const toe = new CylinderGeometry(0.018, 0.018, 0.02, 8 + detail * 2);
        toe.rotateX(Math.PI / 2);
        toe.translate(x, y, 0.56);
        smooth(paintSolid(toe, palette.coral));
      }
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
    case "ball":
    case "catBall": {
      // Centered on the origin: it rolls.
      const radius = data.body?.type === "ball" ? data.body.radius : size.w / 2;
      const ball = new IcosahedronGeometry(radius, 1 + detail);
      const cat = data.id === "catBall";
      swinging(
        paintVertices(ball, (p, out) => {
          // Clean color panels (like a toy ball), so rolling shows.
          const panel = Math.floor(((Math.atan2(p.z, p.x) / Math.PI + 1) * 3) / 2) % 3;
          const band = Math.abs(p.y) < radius * 0.18;
          const colors = cat
            ? [palette.lilac, palette.rose, palette.cream]
            : [palette.coral, palette.butter, palette.sky];
          out.setHex(band ? palette.cream : (colors[panel] as number));
        }),
      );
      break;
    }
    case "scratchingPost":
      smooth(
        roundedBox(size.w, 0.07, size.d, 0.03, detail, solid(palette.cream)),
        sisal(0.075, size.h - 0.1, detail),
        roundedBox(size.w * 0.85, 0.09, size.d * 0.85, 0.04, detail, {
          bottom: palette.cream,
          top: palette.lilac,
        }).translate(0, size.h - 0.08, 0),
      );
      break;
    case "featherToy": {
      // A weighted stand with a feather on a string that swings from the top.
      smooth(
        cylinder(0.13, 0.15, 0.04, 10 + detail * 2, solid(palette.cream)),
        cylinder(0.012, 0.012, size.h, 6, solid(palette.bark)),
      );
      const string = new CylinderGeometry(0.003, 0.003, 0.3, 4);
      string.translate(0, -0.15, 0);
      swinging(paintSolid(string, palette.ink));
      for (let i = 0; i < 3; i++) {
        const feather = new ConeGeometry(0.025, 0.12, 4 + detail);
        feather.rotateZ(Math.PI + (i - 1) * 0.35);
        feather.translate((i - 1) * 0.015, -0.34, 0);
        swinging(paintGradient(feather, { bottom: palette.rose, top: palette.butter }));
      }
      break;
    }
    case "sofa":
      smooth(
        roundedBox(size.w, 0.28, size.d, 0.08, detail, {
          bottom: palette.fabric,
          top: palette.fabric,
        }),
        roundedBox((size.w - 0.4) / 2 - 0.01, 0.16, size.d - 0.24, 0.075, detail, {
          bottom: palette.fabric,
          top: palette.sky,
        }).translate(-(size.w - 0.4) / 4, 0.25, 0.1),
        roundedBox((size.w - 0.4) / 2 - 0.01, 0.16, size.d - 0.24, 0.075, detail, {
          bottom: palette.fabric,
          top: palette.sky,
        }).translate((size.w - 0.4) / 4, 0.25, 0.1),
        roundedBox(size.w, 0.45, 0.22, 0.08, detail, solid(palette.fabric)).translate(
          0,
          0.35,
          -size.d / 2 + 0.11,
        ),
        roundedBox(0.2, 0.25, size.d, 0.08, detail, solid(palette.fabric)).translate(
          -size.w / 2 + 0.1,
          0.35,
          0,
        ),
        roundedBox(0.2, 0.25, size.d, 0.08, detail, solid(palette.fabric)).translate(
          size.w / 2 - 0.1,
          0.35,
          0,
        ),
      );
      break;
    case "chewRope": {
      // A twisted rope with spiral stripes, and chunky knots at the ends.
      const length = size.w - 0.08;
      const rope = new CylinderGeometry(0.026, 0.026, length, 8 + detail * 2, 6 + detail * 4);
      paintVertices(rope, (p, out) => {
        const twist = Math.atan2(p.z, p.x) * 2 + (p.y / length) * 40;
        out.setHex(Math.sin(twist) > 0 ? palette.sky : palette.cream);
      });
      rope.rotateZ(Math.PI / 2);
      rope.translate(0, 0.03, 0);
      smooth(rope);
      for (const side of [-1, 1]) {
        const knot = new IcosahedronGeometry(0.05, 1 + detail);
        knot.scale(0.85, 1, 1);
        knot.translate((side * (size.w - 0.08)) / 2, 0.045, 0);
        smooth(paintSolid(knot, palette.coral));
      }
      break;
    }
    case "perch": {
      const bar = new CylinderGeometry(0.012, 0.012, size.w, 6 + detail * 2);
      bar.rotateZ(Math.PI / 2);
      bar.translate(0, (data.perch?.y ?? 0) - 0.012, 0);
      smooth(paintGradient(bar, { bottom: palette.bark, top: palette.peach }));
      break;
    }
    case "bell": {
      const chain = new CylinderGeometry(0.002, 0.002, 0.05, 4);
      chain.translate(0, -0.025, 0);
      const bell = new ConeGeometry(0.022, 0.035, 8 + detail * 2);
      bell.translate(0, -0.065, 0);
      swinging(paintSolid(chain, palette.steel), paintGradient(bell, solid(palette.butter)));
      break;
    }
    case "birdChew": {
      const string = new CylinderGeometry(0.002, 0.002, 0.06, 4);
      string.translate(0, -0.03, 0);
      smooth(paintSolid(string, palette.kraftDeep));
      const colors = [palette.coral, palette.mint, palette.butter, palette.sky];
      for (let i = 0; i < 4; i++) {
        smooth(
          roundedBox(0.04, 0.03, 0.04, 0.008, detail, solid(colors[i] as number)).translate(
            0,
            -0.095 - i * 0.033,
            0,
          ),
        );
      }
      break;
    }
    case "nightLight":
      smooth(
        roundedBox(size.w, size.h * 0.6, size.d, 0.015, detail, solid(palette.cream)),
        roundedBox(size.w * 0.8, size.h * 0.4, size.d * 0.8, 0.02, detail, {
          bottom: palette.butter,
          top: palette.sunlight,
        }).translate(0, size.h * 0.6, 0),
      );
      break;
    case "cave": {
      const dome = rock(0.06, detail, random);
      dome.scale(1, 0.8, 1);
      faceted(dome);
      const door = new CylinderGeometry(0.025, 0.025, 0.01, 8);
      door.rotateX(Math.PI / 2);
      door.translate(0, 0.022, 0.045);
      smooth(paintSolid(door, palette.ink));
      break;
    }
    case "bettaLeaf": {
      // A leaf hammock near the surface, held to the glass by a sucker.
      const leaf = new IcosahedronGeometry(0.035, detail);
      leaf.scale(1, 0.12, 0.6);
      smooth(paintGradient(leaf, { bottom: palette.leafDeep, top: palette.leaf }));
      const stem = new CylinderGeometry(0.003, 0.003, 0.04, 4);
      stem.rotateX(Math.PI / 2);
      stem.translate(0, 0, -0.03);
      smooth(paintSolid(stem, palette.leafDeep));
      break;
    }
    case "catBed":
      smooth(
        roundedBox(0.6, 0.1, 0.46, 0.05, detail, { bottom: palette.fabric, top: palette.sky }),
        bolster(0.75, 0.6, 0.09, detail, palette.sky),
        roundedBox(0.52, 0.09, 0.38, 0.045, detail, {
          bottom: palette.cream,
          top: palette.rose,
        }).translate(0, 0.06, 0),
      );
      break;
    case "catTree": {
      // Posts wrapped in sisal rope (fine stripes), with puffy cushioned platforms.
      const cushion = (w: number, d: number, top: number) =>
        roundedBox(w, 0.13, d, 0.06, detail, { bottom: palette.cream, top });
      smooth(
        roundedBox(0.8, 0.1, 0.8, 0.045, detail, solid(palette.cream)),
        sisal(0.085, 1.25, detail),
        sisal(0.07, 0.7, detail).translate(0.22, 0, 0.2),
        cushion(0.6, 0.5, palette.mint).translate(0.12, 0.66, 0.1),
        cushion(0.62, 0.56, palette.lilac).translate(0, 1.22, 0),
      );
      break;
    }
    case "litterBox":
      smooth(
        roundedBox(0.62, 0.18, 0.46, 0.05, detail, { bottom: palette.mint, top: palette.mint }),
        roundedBox(0.52, 0.04, 0.36, 0.02, detail, solid(palette.litter)).translate(0, 0.12, 0),
      );
      break;
    case "rug":
      smooth(roundedBox(size.w, 0.02, size.d, 0.01, detail, solid(palette.rose)));
      break;
    case "window":
      smooth(
        roundedBox(1.4, 1, 0.06, 0.03, detail, solid(palette.cream)),
        roundedBox(1.22, 0.82, 0.07, 0.01, detail, {
          bottom: palette.sky,
          top: palette.skyDay,
        }).translate(0, 0.09, 0),
        roundedBox(0.05, 0.82, 0.08, 0.01, detail, solid(palette.cream)).translate(0, 0.09, 0),
      );
      break;
    case "plant":
      parts = plant(context, 0.8);
      break;
    case "swing": {
      // Hangs from the cage roof: a ring and a little perch.
      const ring = new TorusGeometry(0.1, 0.006, 5, 10 + detail * 4);
      ring.translate(0, -0.1, 0);
      swinging(paintSolid(ring, palette.steel));
      const bar = new CylinderGeometry(0.008, 0.008, 0.2, 6);
      bar.rotateZ(Math.PI / 2);
      bar.translate(0, -0.19, 0);
      swinging(paintSolid(bar, palette.bark));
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
      const h = Math.min(0.18, context.headroom * 0.6);
      smooth(
        cylinder(0.01, 0.01, h, 8, { bottom: palette.steel, top: palette.glass }),
        cylinder(0.012, 0.012, 0.02, 8, solid(palette.ink)).translate(0, h, 0),
      );
      break;
    }
    case "filter": {
      // Hangs from the rim: its top sits at the top of the tank whatever its scale.
      const h = Math.min(0.15, context.headroom * 0.5);
      const top = context.headroom / s;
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
      throw new Error(`no model for item ${data.id}`);
  }

  for (const geometry of [...parts.smooth, ...parts.faceted, ...moving.smooth, ...moving.faceted]) {
    if (geometry.getAttribute("uv")) geometry.deleteAttribute("uv");
    if (s !== 1) geometry.scale(s, s, s);
  }
  return { ...parts, moving };
}

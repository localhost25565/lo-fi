import {
  type Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  type InterleavedBufferAttribute,
  Vector3,
} from "three";
import { type CharacterLook, LOOK_SLOT_IDS } from "../../sim/player.ts";
import { type Detail, paintGradient } from "../kit/paint.ts";
import { RigBuilder, type RigModel, skinGeometry } from "../kit/rig.ts";
import type { Sculpt } from "../kit/sculpt.ts";
import { type PaletteColor, palette } from "../palette.ts";
import { bodyOccluders, bottomParts, shoeParts, topParts } from "./character/clothes.ts";
import { glassesParts, hatParts, hatShape } from "./character/extras.ts";
import { hairParts, hairShape } from "./character/hair.ts";
import { headParts, headShape } from "./character/head.ts";
import {
  BODY,
  type Bones,
  type Occluder,
  type Part,
  type Side,
  type Style,
  TINT,
  type Tint,
  occluder,
  on,
} from "./character/part.ts";

/**
 * The player's character, built in code like a smooth clay figure: a big round
 * head about a third of its height, oval black eyes, a small smile, chunky
 * hair, and soft clothes with rounded hems. Every slot of a look (hair, hat,
 * top, shoes…) is its own part (models/character/…), so any style goes with
 * any other.
 *
 * Building has two steps. The shape depends only on the styles: each slot's
 * parts are kept once made, so changing one slot makes only that one again. The
 * colors are then dyed onto a copy, so trying colors is instant. One skinned mesh in two groups, matte and glossy (two draw calls),
 * posed by animation/characterAnimator.ts. Meters; feet on y = 0; facing +z.
 */

function skeleton(rig: RigBuilder): Bones {
  const hips = rig.bone("hips", -1, 0, BODY.hips, 0);
  const spine = rig.bone("spine", hips, 0, BODY.waist + 0.03, 0);
  const head = rig.bone("head", spine, 0, BODY.neck, -0.004);
  const eyes = rig.bone("eyes", head, 0, BODY.head.y - 0.027, 0.15);
  const limb = (name: string, side: Side, parent: number, at: Vector3) => {
    const p = on(side, at);
    return rig.bone(`${name}${side > 0 ? "L" : "R"}`, parent, p.x, p.y, p.z);
  };
  const pair = (make: (side: Side) => number): Record<Side, number> => ({
    [1]: make(1),
    [-1]: make(-1),
  });
  const arm = pair((side) => limb("arm", side, spine, BODY.shoulder));
  const fore = pair((side) => limb("fore", side, arm[side], BODY.elbow));
  const leg = pair((side) => limb("leg", side, hips, BODY.hip));
  const shin = pair((side) => limb("shin", side, leg[side], BODY.knee));
  return { hips, spine, head, eyes, arm, fore, leg, shin };
}

/** How far out from a surface other parts still darken it, in meters. */
const SHADE_REACH = 0.055;

/** Soft darkening where another part sits close (0 open to 1 enclosed). */
function shadeAt(p: Vector3, n: Vector3, occluders: readonly Occluder[]): number {
  const near = occluders.filter(
    // Too far to darken this point, however the surface faces.
    ({ shape, bounds }) =>
      bounds.distanceToPoint(p) < 2 * SHADE_REACH &&
      shape.distance(p.x, p.y, p.z) < 2 * SHADE_REACH,
  );
  if (near.length === 0) return 0;
  let shade = 0;
  let weight = 1;
  for (let i = 1; i <= 4; i++) {
    const t = (SHADE_REACH * i) / 4;
    let nearest = t;
    for (const { shape } of near)
      nearest = Math.min(nearest, shape.distance(p.x + n.x * t, p.y + n.y * t, p.z + n.z * t));
    shade += (weight * Math.max(0, t - nearest)) / t;
    weight *= 0.7;
  }
  return Math.min(1, shade * 0.62);
}

/** Each part's `prepare`d vertex colors, by the shapes close enough to darken it. */
const shaded = new WeakMap<Part, Map<string, BufferAttribute>>();

/**
 * A copy of a part's geometry with what coloring needs written into its vertex
 * colors for now: which area each vertex is, how lit it is, and how rosy.
 * `dye` turns that into real colors.
 */
function prepare(part: Part, occluders: readonly Occluder[]): BufferGeometry {
  const { self, blush, glossy } = part;
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(part.geometry.attributes))
    geometry.setAttribute(name, attribute);
  geometry.setIndex(part.geometry.index);
  part.geometry.computeBoundingBox();
  const reach = (part.geometry.boundingBox as Box3).clone().expandByScalar(2 * SHADE_REACH);
  const near = glossy
    ? []
    : occluders.filter((o) => !self?.includes(o.id) && o.bounds.intersectsBox(reach));
  const key = near.map((o) => o.key).join();
  const known = shaded.get(part) ?? new Map<string, BufferAttribute>();
  shaded.set(part, known);
  let colors = known.get(key);
  if (!colors) {
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const tint = geometry.getAttribute("tint");
    const data = new Float32Array(position.count * 3);
    const p = new Vector3();
    const n = new Vector3();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      data[i * 3] = tint.getX(i);
      data[i * 3 + 1] = 1 - 0.5 * shadeAt(p, n, near);
      data[i * 3 + 2] = blush ? blush(p) : 0;
    }
    colors = new BufferAttribute(data, 3);
    known.set(key, colors);
  }
  geometry.setAttribute("color", colors);
  return geometry;
}

/** What one slot wears, made and skinned: its parts, and its whole shape if others need it. */
type Piece = { parts: Part[]; shape: Sculpt | null };

/** Every piece made so far. There are only a few styles, so none are thrown away. */
const pieces = new Map<string, Piece>();

function piece(key: string, make: () => Piece): Piece {
  let made = pieces.get(key);
  if (!made) {
    made = make();
    for (const part of made.parts) skinGeometry(part.geometry, part.skin);
    pieces.set(key, made);
  }
  return made;
}

function buildShape(style: Style, detail: Detail): RigModel {
  const rig = new RigBuilder();
  const bones = skeleton(rig);
  const plain = (parts: Part[]): Piece => ({ parts, shape: null });
  const hat = piece(`${detail} hat ${style.hat}`, () => {
    const shape = hatShape(style.hat);
    return { parts: shape ? hatParts(shape, style.hat, bones, detail) : [], shape };
  });
  const underHat = hat.shape !== null;
  const hair = piece(`${detail} hair ${style.hair} ${underHat}`, () => {
    const shape = hairShape(style.hair, underHat);
    return { parts: hairParts(shape, style.hair, underHat, bones, detail), shape };
  });
  const boots = style.shoes === "boots";
  const covers = [hair, hat].flatMap(({ shape }) => (shape ? [shape] : []));
  const worn = [
    piece(`${detail} head ${style.hair} ${style.hat}`, () =>
      plain(
        headParts(bones, detail, (x, y, z) => Math.min(...covers.map((c) => c.distance(x, y, z)))),
      ),
    ),
    hair,
    hat,
    piece(`${detail} glasses ${style.glasses}`, () =>
      plain(glassesParts(style.glasses, bones, detail)),
    ),
    piece(`${detail} top ${style.top}`, () => plain(topParts(style.top, bones, detail))),
    piece(`${detail} bottoms ${style.bottoms} ${boots}`, () =>
      plain(bottomParts(style.bottoms, boots, bones, detail)),
    ),
    piece(`${detail} shoes ${style.shoes}`, () => plain(shoeParts(style.shoes, bones, detail))),
  ];
  const occluders = [occluder("head", "", headShape), ...bodyOccluders(style)];
  if (hair.shape) occluders.push(occluder("hair", `${style.hair} ${underHat}`, hair.shape));
  if (hat.shape) occluders.push(occluder("hat", style.hat, hat.shape));
  for (const { parts } of worn)
    for (const part of parts) rig.add(prepare(part, occluders), part.skin, part.glossy);
  return rig.build();
}

/** The shapes made lately, by style and detail; the oldest goes first. */
const shapes = new Map<string, RigModel>();
const KEPT_SHAPES = 6;

function shapeOf(look: CharacterLook, detail: Detail): RigModel {
  const key = `${detail}:${LOOK_SLOT_IDS.map((slot) => look[slot].style).join("/")}`;
  let shape = shapes.get(key);
  if (shape) shapes.delete(key);
  else {
    const style = {} as Style;
    for (const slot of LOOK_SLOT_IDS) style[slot] = look[slot].style;
    shape = buildShape(style, detail);
  }
  shapes.set(key, shape);
  if (shapes.size > KEPT_SHAPES) shapes.delete(shapes.keys().next().value as string);
  return shape;
}

/** Each area's color for a look. */
function dyes(look: CharacterLook): Color[] {
  const slot = (id: keyof CharacterLook, shade = 1) =>
    new Color(palette[look[id].color as PaletteColor] ?? palette.ink).multiplyScalar(shade);
  const plain = (name: PaletteColor) => new Color(palette[name]);
  const white = plain("clothWhite");
  const colors: Record<Tint, Color> = {
    [TINT.skin]: slot("skin"),
    [TINT.mouth]: plain("mouth"),
    [TINT.eye]: plain("eyeBlack"),
    [TINT.hair]: slot("hair"),
    [TINT.brow]: slot("hair", 0.6),
    [TINT.hairTie]: plain("clothRed"),
    [TINT.top]: slot("top"),
    [TINT.cord]: white,
    [TINT.bottoms]: slot("bottoms"),
    [TINT.shoes]: slot("shoes"),
    [TINT.sole]: look.shoes.style === "boots" ? slot("shoes", 0.5) : white,
    [TINT.lace]: white,
    [TINT.sock]: white,
    [TINT.hat]: slot("hat"),
    [TINT.hatTrim]: slot("hat", 0.86),
    [TINT.badge]: look.hat.color === "clothWhite" ? plain("clothCharcoal") : white,
    [TINT.glasses]: slot("glasses"),
  };
  return Object.keys(colors)
    .map(Number)
    .sort((a, b) => a - b)
    .map((id) => colors[id as Tint]);
}

const blushColor = new Color(palette.blush);

/** Turns what `prepare` wrote into a look's real colors. */
function dye(
  data: BufferAttribute | InterleavedBufferAttribute,
  look: CharacterLook,
): BufferAttribute {
  const colors = dyes(look);
  const out = new Float32Array(data.count * 3);
  const color = new Color();
  // Cheeks glow less strongly on deeper skin.
  const skin = colors[TINT.skin] as Color;
  const blushing = 0.2 + 0.35 * Math.min(1, (skin.r + skin.g + skin.b) / 1.2);
  for (let i = 0; i < data.count; i++) {
    color.copy(colors[Math.round(data.getX(i))] as Color);
    const rosy = data.getZ(i);
    if (rosy > 0) color.lerp(blushColor, rosy * blushing);
    color.multiplyScalar(data.getY(i));
    out[i * 3] = color.r;
    out[i * 3 + 1] = color.g;
    out[i * 3 + 2] = color.b;
  }
  return new BufferAttribute(out, 3);
}

/** Builds the character for a look, with its skeleton. Fewer facets on low detail. */
export function buildCharacter(look: CharacterLook, detail: Detail): RigModel {
  const shape = shapeOf(look, detail);
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.geometry.attributes))
    geometry.setAttribute(name, name === "color" ? dye(attribute, look) : attribute);
  geometry.setIndex(shape.geometry.index);
  for (const group of shape.geometry.groups)
    geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.boundingBox = shape.geometry.boundingBox;
  geometry.boundingSphere = shape.geometry.boundingSphere;
  return { geometry, bones: shape.bones, height: shape.height };
}

/** A round stage for the character to stand on (rounded, toy-like). */
export function buildStage(detail: Detail): BufferGeometry {
  const sides = 20 + detail * 8;
  const top = new CylinderGeometry(0.52, 0.55, 0.06, sides, 1);
  top.translate(0, -0.03, 0);
  top.deleteAttribute("uv");
  const bottom = new Color(palette.cream).multiplyScalar(0.8).getHex();
  return paintGradient(top, { bottom, top: palette.cream });
}

import { BufferAttribute, BufferGeometry, Color } from "three";
import { type PaletteColor, palette } from "../palette.ts";

/**
 * Dyeing: a model built this way knows which region each spot belongs to and
 * how shaded it is there, never a color. The colors go on afterwards, in a few
 * milliseconds, so a pet in other colors, or with a marking more or less,
 * shares the very same shape and costs only its own vertex colors.
 */

/** A region's name, and how dark it is there compared with its color (1: just that color). */
export type Layer = readonly [ink: string, tone?: number];

/** What a spot is colored with. */
export type Dye =
  /** Always the same color (a pupil, a whisker). */
  | { always: PaletteColor }
  /** The highest of these layers whose region has a color; `edge` is a region it can fade into. */
  | { layers: readonly Layer[]; edge?: string };

/** Every dye used so far, numbered. There are only a few dozen, whatever is built. */
const dyes: Dye[] = [];
const numbers = new Map<string, number>();

/** A dye's number, for the first value of a vertex's `color` (see `dyed`). */
export function dyeNumber(dye: Dye): number {
  const key = JSON.stringify(dye);
  let number = numbers.get(key);
  if (number === undefined) {
    number = dyes.push(dye) - 1;
    numbers.set(key, number);
  }
  return number;
}

/**
 * Marks a geometry's vertices for dyeing. Until it's dyed, `color` holds three
 * numbers instead of a color: the dye, how shaded the vertex is, and how far it
 * fades into the dye's `edge` (0 to 1).
 */
export function dyed<T extends BufferGeometry>(
  geometry: T,
  dye: (vertex: number) => number,
  shade: (vertex: number) => number = () => 1,
  fade: (vertex: number) => number = () => 0,
): T {
  const { count } = geometry.getAttribute("position");
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    out[i * 3] = dye(i);
    out[i * 3 + 1] = shade(i);
    out[i * 3 + 2] = fade(i);
  }
  geometry.setAttribute("color", new BufferAttribute(out, 3));
  return geometry;
}

/** Marks a whole geometry for one dye. */
export function dyedSolid<T extends BufferGeometry>(geometry: T, dye: Dye): T {
  const number = dyeNumber(dye);
  return dyed(geometry, () => number);
}

const linear = (name: string | undefined): Color =>
  new Color(palette[name as PaletteColor] ?? palette.cream);

/** The real colors of a marked geometry, for the color each region has. */
function mix(marked: BufferGeometry, inks: Readonly<Record<string, string | undefined>>) {
  const own = dyes.map((dye) => {
    if ("always" in dye) return linear(dye.always);
    const [ink, tone] = dye.layers.findLast(([name]) => inks[name]) ?? [""];
    return linear(inks[ink]).multiplyScalar(tone ?? 1);
  });
  const edges = dyes.map((dye, i) =>
    "edge" in dye && dye.edge && inks[dye.edge] ? linear(inks[dye.edge]) : (own[i] as Color),
  );
  const data = marked.getAttribute("color");
  const out = new Float32Array(data.count * 3);
  for (let i = 0; i < data.count; i++) {
    const number = data.getX(i);
    const shade = data.getY(i);
    const fade = data.getZ(i);
    const a = own[number] as Color;
    const b = edges[number] as Color;
    out[i * 3] = (a.r + (b.r - a.r) * fade) * shade;
    out[i * 3 + 1] = (a.g + (b.g - a.g) * fade) * shade;
    out[i * 3 + 2] = (a.b + (b.b - a.b) * fade) * shade;
  }
  return new BufferAttribute(out, 3);
}

/** A marked geometry in real colors. It shares everything but the colors with the marked one. */
export function dyeGeometry(
  marked: BufferGeometry,
  inks: Readonly<Record<string, string | undefined>>,
): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(marked.attributes))
    geometry.setAttribute(name, name === "color" ? mix(marked, inks) : attribute);
  for (const { start, count, materialIndex } of marked.groups)
    geometry.addGroup(start, count, materialIndex);
  geometry.boundingBox = marked.boundingBox;
  geometry.boundingSphere = marked.boundingSphere;
  return geometry;
}

/** Releases a dyed geometry's own colors. What it shares with others stays. */
export function disposeDyed(geometry: BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes))
    if (name !== "color") geometry.deleteAttribute(name);
  geometry.dispose();
}

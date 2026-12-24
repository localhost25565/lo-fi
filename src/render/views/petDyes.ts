import type { BufferGeometry } from "three";
import type { Animal } from "../../sim/entities/animal.ts";
import { type PetLook, petInks } from "../../sim/entities/petLook.ts";
import { disposeDyed, dyeGeometry } from "../kit/dye.ts";
import type { Detail } from "../kit/paint.ts";
import type { RigModel } from "../kit/rig.ts";
import type { Ink } from "../models/looks.ts";
import type { ModelModule } from "../models/module.ts";
import { LOOKS } from "../../content/animals/index.ts";

/**
 * The shapes pets are drawn with, and their colors. A shape takes a second or
 * so to build, so there's one per breed (and one per collar or bandana it has
 * worn), kept. Colors take a few milliseconds: each look in use has its own,
 * shared by pets that look the same and released with the last of them.
 */

/** What can be worn: the slot, which is also the region its color is under. */
const WORN = ["collar", "bandana"] as const;

/** A pet's shapes in its own colors: its body, and what it wears. */
export type Dressed = { body: BufferGeometry; worn: BufferGeometry[]; keys: string[] };

const shapes = new Map<string, RigModel>();
const wear = new Map<string, BufferGeometry | null>();
const dyes = new Map<string, { geometry: BufferGeometry; users: number }>();

type Inks = Partial<Record<Ink, string>>;

/** The breed's shape, built the first time it's needed. */
export function petShape(breedId: string, module: ModelModule, detail: Detail): RigModel {
  const key = `${breedId}:${detail}`;
  let shape = shapes.get(key);
  if (!shape) {
    const look = LOOKS[breedId];
    if (!look) throw new Error(`no look for ${breedId}`);
    shape = module.buildModel(look, detail);
    shapes.set(key, shape);
  }
  return shape;
}

/** A shape in these colors, shared with every pet that has the same ones. */
function take(shape: string, marked: BufferGeometry, inks: Inks, keys: string[]): BufferGeometry {
  const key = `${shape} ${JSON.stringify(inks)}`;
  let dyed = dyes.get(key);
  if (!dyed) {
    dyed = { geometry: dyeGeometry(marked, inks), users: 0 };
    dyes.set(key, dyed);
  }
  dyed.users++;
  keys.push(key);
  return dyed.geometry;
}

/** Everything a pet with this look is drawn with. Give it back with `undress` when done. */
export function dress(animal: Animal, look: PetLook, detail: Detail): Dressed {
  const id = `${animal.breed.id}:${detail}`;
  const shape = shapes.get(id);
  if (!shape) throw new Error(`${id} has no shape yet`);
  const { collar, bandana, ...body } = petInks(animal.breed.id, look);
  const colors = { collar, bandana };
  const keys: string[] = [];
  const worn: BufferGeometry[] = [];
  const dressed = { body: take(id, shape.geometry, body, keys), worn, keys };
  for (const slot of WORN) {
    const color = colors[slot];
    const style = look[slot]?.style;
    if (!color || !style) continue;
    const key = `${id}:${slot}:${style}`;
    let marked = wear.get(key);
    if (marked === undefined) {
      marked = shape.wear?.(slot, style) ?? null;
      wear.set(key, marked);
    }
    if (!marked) continue;
    // Dots stand out from the cloth, whatever its color.
    const dots = color === "clothWhite" ? "clothCharcoal" : "clothWhite";
    worn.push(take(key, marked, { [slot]: color, dots }, keys));
  }
  return dressed;
}

/** Gives back what `dress` returned; colors no other pet has are released. */
export function undress(dressed: Dressed): void {
  for (const key of dressed.keys) {
    const dyed = dyes.get(key);
    if (!dyed || --dyed.users > 0) continue;
    disposeDyed(dyed.geometry);
    dyes.delete(key);
  }
}

import type { Animal } from "../entities/animal.ts";
import type { Breed, Feature, SizeUnit } from "../entities/breed.ts";
import { Food } from "../entities/food.ts";
import type { Random } from "../random.ts";
import type { StepContext } from "../step.ts";
import { type Vec3, setVec3 } from "../vec.ts";

export type HabitatKind = "house" | "yard" | "cage" | "tank";

/** A placeholder decor piece: an item id the view knows how to draw, and where it sits. */
export type DecorSpec = {
  item: string;
  x: number;
  z: number;
  y?: number;
  /** Turn around the vertical axis, in radians. */
  turn?: number;
  /** Size multiplier. Default: 1. */
  scale?: number;
};

/** A perch in a cage: a bar along x, centered on (x, y, z). */
export type Perch = { x: number; y: number; z: number; length: number };

/** A habitat size (content/habitats/sizes.ts): the size in its kind's unit, and its dimensions in meters. */
export type HabitatSize = {
  id: string;
  kind: HabitatKind;
  name: string;
  /** Floor area (m²), or gallons for tanks. */
  size: number;
  width: number;
  depth: number;
  height: number;
  /** What upgrading to this size costs in the shop, in coins. */
  price: number;
};

/**
 * A habitat layout (content/habitats/presets.ts): decor and resting spot,
 * positioned for the preset's own width, depth and height. A habitat of
 * another size spreads the layout out to fit.
 */
export type HabitatPreset = {
  id: string;
  kind: HabitatKind;
  name: string;
  /** The size it's laid out for. */
  size: string;
  width: number;
  depth: number;
  height: number;
  decor: readonly DecorSpec[];
  rest: Vec3;
  perches?: readonly Perch[];
};

/** A habitat's layout at its current size. Sizes in meters. */
export type HabitatSpec = {
  name: string;
  /** Size in the kind's unit: floor area (m²), or gallons for tanks. */
  size: number;
  width: number;
  depth: number;
  height: number;
  decor: readonly DecorSpec[];
  /** Where pets sleep (a dog house, a cat bed, a high perch, a plant in a tank). */
  rest: Vec3;
  perches?: readonly Perch[];
};

export type HousingCheck =
  | { ok: true; cramped: boolean }
  | { ok: false; reason: "wrong-home" | "wrong-unit" | "too-small" | "full" };

/** How many portions of food can lie in one habitat at once. */
export const MAX_FOOD = 16;
/** Dirt at which a habitat shows it needs cleaning, and at which it starts to harm. */
export const DIRT_NOTICE = 0.3;
export const DIRT_HARM = 0.5;

/** Saved form of a habitat. Its pets are saved on their own and point back to it. */
export type HabitatJSON = {
  id: string;
  kind: HabitatKind;
  preset: string;
  size: string;
  /** Only when it differs from the preset's name. */
  name?: string;
  dirt?: number;
  /** Food on the floor: x, y, z, amount, age for each portion. */
  food?: number[];
  /** Where it sits on the home map (hex cell q, r). */
  at?: [number, number];
  heater?: boolean;
  filter?: boolean;
};

/** Lays a preset out at a size: spreads positions to fit; things get a little bigger in bigger homes. */
export function layOut(preset: HabitatPreset, size: HabitatSize, name: string): HabitatSpec {
  const sx = size.width / preset.width;
  const sy = size.height / preset.height;
  const sz = size.depth / preset.depth;
  const grow = Math.sqrt(Math.min(sx, sz));
  return {
    name,
    size: size.size,
    width: size.width,
    depth: size.depth,
    height: size.height,
    rest: { x: preset.rest.x * sx, y: preset.rest.y * sy, z: preset.rest.z * sz },
    decor: preset.decor.map((d) => {
      const spec: DecorSpec = { ...d, x: d.x * sx, z: d.z * sz };
      if (d.y !== undefined) spec.y = d.y * sy;
      if (grow !== 1) spec.scale = (d.scale ?? 1) * grow;
      return spec;
    }),
    perches: preset.perches?.map((p) => ({
      x: p.x * sx,
      y: p.y * sy,
      z: p.z * sz,
      length: p.length * sx,
    })),
  };
}

/**
 * A place pets live: its size, conditions (temperature, cleanliness), the pets
 * in it and the food on its floor. Subclasses say what kind of home it is.
 */
export class Habitat {
  readonly id: string;
  readonly preset: HabitatPreset;
  #sizeTier: HabitatSize;
  #name: string;
  spec: HabitatSpec;
  /** Where it sits on the home map. */
  cell: { q: number; r: number } = { q: 0, r: 0 };
  readonly animals: Animal[] = [];
  /** The food pool: inactive slots are free. */
  readonly food: Food[] = [];
  /** 0 (spotless) to 1 (filthy). */
  dirt = 0;
  #dirtyShown = false;

  constructor(id: string, preset: HabitatPreset, size: HabitatSize, name = preset.name) {
    if (preset.kind !== size.kind) throw new Error(`${preset.id} doesn't fit a ${size.kind} size`);
    this.id = id;
    this.preset = preset;
    this.#sizeTier = size;
    this.#name = name;
    this.spec = layOut(preset, size, name);
    for (let i = 0; i < MAX_FOOD; i++) this.food.push(new Food());
  }

  /** Its size tier (content/habitats/sizes.ts). */
  get sizeTier(): HabitatSize {
    return this.#sizeTier;
  }

  /** Upgrades it to a bigger size: the layout spreads out, food and pets stay inside. */
  resize(size: HabitatSize): void {
    if (size.kind !== this.kind) throw new Error(`${this.name} can't become a ${size.name}`);
    this.#sizeTier = size;
    this.relayOut();
    for (const food of this.food) if (food.active) this.keepFoodInside(food);
  }

  /** Works out the layout again (after a resize, or new gear). */
  protected relayOut(): void {
    this.spec = layOut(this.preset, this.#sizeTier, this.#name);
  }

  get kind(): HabitatKind {
    throw new Error("Habitat subclasses say their kind");
  }

  get name(): string {
    return this.#name;
  }

  get size(): number {
    return this.spec.size;
  }

  get unit(): SizeUnit {
    return "m²";
  }

  get features(): readonly Feature[] {
    return [];
  }

  /** Temperature in °C. */
  temperature(_daylight: number): number {
    return 21;
  }

  /** 1 is spotless, 0 is filthy. */
  get cleanliness(): number {
    return 1 - this.dirt;
  }

  /** Height of the floor pets walk on and food lands on. */
  get floorY(): number {
    return 0;
  }

  /**
   * Whether a pet of this breed could live here, with the pets already here.
   * `spaceScale` is how much of an adult's space it takes (babies take less).
   * The habitat must be at least the breed's minimum size whatever its age.
   */
  canHouse(breed: Breed, spaceScale = 1): HousingCheck {
    for (const feature of breed.needsFeatures) {
      if (!this.features.includes(feature)) return { ok: false, reason: "wrong-home" };
    }
    if (breed.space.unit !== this.unit) return { ok: false, reason: "wrong-unit" };
    if (this.size < breed.space.min) return { ok: false, reason: "too-small" };
    let min = breed.space.min * spaceScale;
    let comfortable = breed.space.comfortable * spaceScale;
    for (const animal of this.animals) {
      if (!animal.alive) continue;
      min += animal.breed.space.min * animal.spaceScale;
      comfortable += animal.breed.space.comfortable * animal.spaceScale;
    }
    if (this.size < min - 1e-9) return { ok: false, reason: "full" };
    return { ok: true, cramped: this.size < comfortable - 1e-9 };
  }

  /** Space for everyone living here: 1 or more is comfortable, less is cramped. */
  get spaceRatio(): number {
    let comfortable = 0;
    for (const animal of this.animals)
      if (animal.alive) comfortable += animal.breed.space.comfortable * animal.spaceScale;
    return comfortable > 0 ? this.size / comfortable : 1;
  }

  /** Adds a pet. Throws if it can't live here (it isn't offered for a habitat that's too small). */
  add(animal: Animal): void {
    const check = this.canHouse(animal.breed, animal.spaceScale);
    if (!check.ok) throw new Error(`${animal.name} can't live in ${this.name}: ${check.reason}`);
    this.animals.push(animal);
    animal.habitat = this;
  }

  /** How much of a pet's mess dirties this habitat (tanks dilute it and filters clear it). */
  messScale(_animal: Animal): number {
    return 1;
  }

  /** Seconds before dropped food spoils, and how much dirt it leaves per portion. */
  get spoilAfter(): number {
    return 240;
  }

  get spoilDirt(): number {
    return 0.15;
  }

  /** Where food dropped at (x, z) first appears. */
  dropY(): number {
    return this.floorY;
  }

  /** Drops one portion of food at (x, z), kept inside the habitat. False if the floor is full. */
  dropFood(x: number, z: number, amount: number): boolean {
    for (const food of this.food) {
      if (food.active) continue;
      const hw = this.spec.width / 2 - 0.05 * this.spec.width;
      const hd = this.spec.depth / 2 - 0.05 * this.spec.depth;
      food.place(clamp(x, -hw, hw), this.dropY(), clamp(z, -hd, hd), amount);
      this.keepFoodInside(food);
      return true;
    }
    return false;
  }

  /** Shapes like round bowls pull food back inside. */
  protected keepFoodInside(_food: Food): void {}

  /** Food in the habitat right now, in portions. */
  get foodLeft(): number {
    let total = 0;
    for (const food of this.food) if (food.active) total += food.amount;
    return total;
  }

  /** The nearest food to a point, or null. */
  nearestFood(from: Vec3): Food | null {
    let best: Food | null = null;
    let bestDistance = Infinity;
    for (const food of this.food) {
      if (!food.active) continue;
      const d = (food.x - from.x) ** 2 + (food.y - from.y) ** 2 + (food.z - from.z) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = food;
      }
    }
    return best;
  }

  /** Removes dirt (the player scrubbing). `amount` 1 cleans a filthy habitat completely. */
  clean(amount: number): void {
    if (amount > 0) this.dirt = Math.max(0, this.dirt - amount);
  }

  /** Where a pet sleeps. */
  restSpot(animal: Animal, out: Vec3): Vec3 {
    const r = this.spec.rest;
    return this.keepInside(animal, setVec3(out, r.x, r.y, r.z));
  }

  /** A random place for a pet to go (walkers stay on the floor). */
  randomSpot(animal: Animal, random: Random, out: Vec3): Vec3 {
    const { width, depth } = this.spec;
    setVec3(
      out,
      random.range(-width / 2, width / 2),
      this.floorY,
      random.range(-depth / 2, depth / 2),
    );
    return this.keepInside(animal, out);
  }

  /** Moves a point inside the area this pet can reach. */
  keepInside(animal: Animal, point: Vec3): Vec3 {
    const margin = animal.breed.length * 0.6;
    const hw = Math.max(0, this.spec.width / 2 - margin);
    const hd = Math.max(0, this.spec.depth / 2 - margin);
    point.x = clamp(point.x, -hw, hw);
    point.z = clamp(point.z, -hd, hd);
    if (animal.breed.moves === "walks") point.y = this.floorY;
    return point;
  }

  /** Moves food and mess, spoils old food. Runs every simulation step. */
  step(dt: number, ctx: StepContext): void {
    for (const food of this.food) {
      if (!food.active) continue;
      food.age += dt;
      this.moveFood(food, dt);
      if (food.age > this.spoilAfter) {
        this.dirt = Math.min(1, this.dirt + food.amount * this.spoilDirt);
        food.clear();
      }
    }
    for (const animal of this.animals) animal.step(dt, ctx);
  }

  /** Food sinks in water; on land it just lies there. */
  protected moveFood(_food: Food, _dt: number): void {}

  /** Mess and needs, a few times a second. */
  updateNeeds(dt: number, ctx: StepContext): void {
    let mess = 0;
    for (const animal of this.animals) {
      if (animal.alive) mess += animal.breed.mess * this.messScale(animal);
    }
    this.dirt = Math.min(1, this.dirt + (mess / ctx.cycle) * dt);
    for (const animal of this.animals) animal.updateNeeds(dt, ctx);

    const dirty = this.dirt > DIRT_NOTICE;
    if (dirty !== this.#dirtyShown) {
      this.#dirtyShown = dirty;
      ctx.events.push({ type: "habitat", habitatId: this.id, name: this.name, dirty });
    }
  }

  /**
   * How loudly this habitat asks for attention: 0 nothing, 1 a first sign,
   * 2 something is harming a pet, 3 a pet is sick or dying.
   */
  get attention(): number {
    let level = this.dirt > DIRT_HARM ? 2 : this.dirt > DIRT_NOTICE ? 1 : 0;
    for (const animal of this.animals) level = Math.max(level, animal.signLevel);
    return level;
  }

  /** Takes a pet out (it moves elsewhere). */
  remove(animal: Animal): void {
    const index = this.animals.indexOf(animal);
    if (index >= 0) this.animals.splice(index, 1);
    if (animal.habitat === this) animal.habitat = null;
  }

  toJSON(): HabitatJSON {
    const json: HabitatJSON = {
      id: this.id,
      kind: this.kind,
      preset: this.preset.id,
      size: this.#sizeTier.id,
    };
    if (this.#name !== this.preset.name) json.name = this.#name;
    if (this.dirt !== 0) json.dirt = this.dirt;
    const food: number[] = [];
    for (const f of this.food) if (f.active) food.push(f.x, f.y, f.z, f.amount, f.age);
    if (food.length > 0) json.food = food;
    if (this.cell.q !== 0 || this.cell.r !== 0) json.at = [this.cell.q, this.cell.r];
    return json;
  }

  /** Restores the saved state onto a freshly made habitat. */
  restore(json: HabitatJSON): void {
    this.dirt = json.dirt ?? 0;
    this.#dirtyShown = this.dirt > DIRT_NOTICE;
    const food = json.food ?? [];
    for (let i = 0, slot = 0; i + 4 < food.length && slot < this.food.length; i += 5, slot++) {
      const f = this.food[slot] as Food;
      f.place(food[i] ?? 0, food[i + 1] ?? 0, food[i + 2] ?? 0, food[i + 3] ?? 0);
      f.age = food[i + 4] ?? 0;
    }
    this.cell = { q: json.at?.[0] ?? 0, r: json.at?.[1] ?? 0 };
  }
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

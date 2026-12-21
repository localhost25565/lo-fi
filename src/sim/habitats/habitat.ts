import { itemData } from "../../content/items/index.ts";
import { defaultSurface, surfaceData } from "../../content/surfaces/index.ts";
import type { Item, ItemData, ItemJSON } from "../build/item.ts";
import { makeItem } from "../build/item.ts";
import { Layout } from "../build/layout.ts";
import { type Room, footprintOf, inside, quarterTurns, snap } from "../build/placement.ts";
import type { SurfaceData, SurfaceSlot } from "../build/surface.ts";
import type { Animal } from "../entities/animal.ts";
import type { Breed, Feature, SizeUnit } from "../entities/breed.ts";
import { Food } from "../entities/food.ts";
import { PhysicsWorld } from "../physics/physicsWorld.ts";
import type { Random } from "../random.ts";
import type { StepContext } from "../step.ts";
import { type Vec3, setVec3 } from "../vec.ts";

export type HabitatKind = "house" | "yard" | "cage" | "tank";

/** An item in a preset's starting layout: its id (content/items/) and where it sits. */
export type PresetItem = {
  item: string;
  x: number;
  z: number;
  /** Turn around the vertical axis, in radians. */
  turn?: number;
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
 * A habitat's starting layout (content/habitats/presets.ts): items and a
 * resting spot (used when no item offers one), positioned for the preset's own
 * width and depth. A habitat of another size spreads the layout out to fit.
 * After that, the layout is the player's (build mode).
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
  items: readonly PresetItem[];
  rest: Vec3;
};

/** A habitat's size and fallback resting spot at its current size. Sizes in meters. */
export type HabitatSpec = {
  name: string;
  /** Size in the kind's unit: floor area (m²), or gallons for tanks. */
  size: number;
  width: number;
  depth: number;
  height: number;
  /** Where pets sleep when no item offers them a bed. */
  rest: Vec3;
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
  /** Placed items (save version 3 on). */
  items: ItemJSON[];
  /** Surfaces other than the defaults (slot → surface id). */
  surfaces?: Partial<Record<SurfaceSlot, string>>;
  /** Tanks: ammonia, nitrite and nitrate (ppm), and how cycled the filter is, when not the defaults. */
  water?: number[];
};

/** A habitat's size and fallback resting spot at a size (positions spread to fit). */
export function layOut(preset: HabitatPreset, size: HabitatSize, name: string): HabitatSpec {
  const sx = size.width / preset.width;
  const sy = size.height / preset.height;
  const sz = size.depth / preset.depth;
  return {
    name,
    size: size.size,
    width: size.width,
    depth: size.depth,
    height: size.height,
    rest: { x: preset.rest.x * sx, y: preset.rest.y * sy, z: preset.rest.z * sz },
  };
}

/** A preset's starting items at a size, as saved items with fresh ids (new habitats, old saves). */
export function presetItems(
  habitatId: string,
  preset: HabitatPreset,
  size: HabitatSize,
  lookup: (id: string) => ItemData = itemData,
): ItemJSON[] {
  const layout = new Layout(habitatId);
  const sx = size.width / preset.width;
  const sz = size.depth / preset.depth;
  for (const spot of preset.items) {
    layout.add(
      makeItem(layout.newId(), lookup(spot.item), spot.x * sx, spot.z * sz, spot.turn ?? 0),
    );
  }
  return layout.toJSON().items;
}

/** Pets push balls as if they were a circle this share of their length across. */
const PUSH_RADIUS = 0.3;

/**
 * A place pets live: its size, conditions (temperature, cleanliness), its
 * layout (placed items and surfaces, with physics for toys that move), the
 * pets in it and the food on its floor. Subclasses say what kind of home it is.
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
  /** What's placed here: items and surfaces. */
  readonly layout: Layout;
  /** Balls that roll and toys that swing. */
  readonly physics = new PhysicsWorld();
  /** 0 (spotless) to 1 (filthy). In a tank: waste on the bottom. */
  dirt = 0;
  #dirtyShown = false;
  #seenLayout = -1;
  #perches: Perch[] = [];

  constructor(id: string, preset: HabitatPreset, size: HabitatSize, name = preset.name) {
    if (preset.kind !== size.kind) throw new Error(`${preset.id} doesn't fit a ${size.kind} size`);
    this.id = id;
    this.preset = preset;
    this.#sizeTier = size;
    this.#name = name;
    this.spec = layOut(preset, size, name);
    for (let i = 0; i < MAX_FOOD; i++) this.food.push(new Food());
    this.layout = new Layout(id);
    this.layout.restore({ items: presetItems(id, preset, size) }, itemData);
  }

  /** Its size tier (content/habitats/sizes.ts). */
  get sizeTier(): HabitatSize {
    return this.#sizeTier;
  }

  /** Upgrades it to a bigger size: items spread out, food and pets stay inside. */
  resize(size: HabitatSize): void {
    if (size.kind !== this.kind) throw new Error(`${this.name} can't become a ${size.name}`);
    const sx = size.width / this.spec.width;
    const sz = size.depth / this.spec.depth;
    this.#sizeTier = size;
    this.spec = layOut(this.preset, size, this.#name);
    const room = this.room;
    for (const item of this.layout.items) {
      const spot = snap(room, item.data, item.x * sx, item.z * sz, item.turn);
      const shape = footprintOf(item.data, spot.x, spot.z, spot.turn);
      if (inside(room, shape)) item.moveTo(spot.x, spot.z, spot.turn);
      else item.moveTo(item.x * sx, item.z * sz, item.turn);
    }
    this.layout.touch();
    for (const food of this.food) if (food.active) this.keepFoodInside(food);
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

  /** The space items go in, for placement rules. */
  get room(): Room {
    return { kind: this.kind, width: this.spec.width, depth: this.spec.depth, radius: 0 };
  }

  /** The surface in a slot (the default unless the player chose another). */
  surface(slot: SurfaceSlot): SurfaceData {
    const id = this.layout.surface(slot);
    return id ? surfaceData(id) : defaultSurface(this.kind, slot);
  }

  /** Height an item sits at: the floor, or mounted part way up (perches, wall and hanging items). */
  itemY(item: Item): number {
    const mount = item.data.mountAt;
    return mount === undefined
      ? this.floorY
      : this.floorY + mount * (this.spec.height - this.floorY);
  }

  /** Perches birds can stand on: from perch items, worked out again when the layout changes. */
  get perches(): readonly Perch[] {
    this.syncLayout();
    return this.#perches;
  }

  /** Works out what depends on the layout, once after each change (perches, physics, gear). */
  protected syncLayout(): void {
    if (this.#seenLayout === this.layout.version) return;
    this.#seenLayout = this.layout.version;
    this.#perches = [];
    for (const item of this.layout.items) {
      const perch = item.data.perch;
      if (!perch) continue;
      const quarter = Math.round(item.turn / (Math.PI / 2)) % 2 !== 0;
      if (quarter) continue; // perches run along x
      this.#perches.push({
        x: item.x,
        y: this.itemY(item) + perch.y,
        z: item.z,
        length: item.data.size.w,
      });
    }
    const room = this.room;
    this.physics.setBounds(room.width / 2, room.depth / 2, room.radius, this.floorY);
    this.physics.setItems(this.layout.items);
    this.layoutChanged();
  }

  /** Subclasses work out their own layout-dependent things (a tank's gear). */
  protected layoutChanged(): void {}

  /** Temperature in °C. */
  temperature(_daylight: number): number {
    return 21;
  }

  /** How dirty it is, 0 to 1: what the player sees and cleans (a tank adds its water). */
  get soiling(): number {
    return this.dirt;
  }

  /** 1 is spotless, 0 is filthy. */
  get cleanliness(): number {
    return 1 - this.soiling;
  }

  /** Water quality for pets that live in water: 1 clean, 0 foul. */
  get waterQuality(): number {
    return this.cleanliness;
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

  /** The item pets of this kind sleep on, if any (the first placed). */
  restItem(animal: Animal): Item | null {
    for (const item of this.layout.items) {
      if (item.data.rests?.includes(animal.breed.kind)) return item;
    }
    return null;
  }

  /** Where a pet sleeps: on an item made for it (a bed, a high perch, a cave), or the layout's spot. */
  restSpot(animal: Animal, out: Vec3): Vec3 {
    const item = this.restItem(animal);
    if (item) {
      setVec3(out, item.x, this.itemY(item) + (item.data.perch?.y ?? 0), item.z);
      if (animal.breed.moves === "swims") out.y += item.data.size.h * 0.5;
    } else {
      const r = this.spec.rest;
      setVec3(out, r.x, r.y, r.z);
    }
    return this.keepInside(animal, out);
  }

  /**
   * Where a pet goes to use an item: beside it, facing it (a scratching post),
   * on it (a perch, a swing), or at a rolling ball.
   */
  useSpot(animal: Animal, item: Item, out: Vec3): Vec3 {
    const body = item.body;
    const data = item.data;
    const y = this.itemY(item);
    if (body?.spec.type === "ball") {
      setVec3(out, body.x, this.floorY, body.z);
    } else if (data.zone === "perch") {
      setVec3(out, item.x, y + (data.perch?.y ?? 0), item.z);
    } else if (data.zone === "hang") {
      const drop = body?.spec.type === "hinge" ? body.spec.length : data.size.h;
      setVec3(out, item.x, y - drop, item.z + data.size.d * 0.6);
    } else if (data.zone === "wall") {
      setVec3(out, item.x, this.floorY, item.z + data.size.d / 2 + animal.breed.length * 0.5);
    } else {
      // Beside it, on the side the pet comes from.
      let dx = animal.position.x - item.x;
      let dz = animal.position.z - item.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-6) {
        dx /= dist;
        dz /= dist;
      } else {
        dx = 0;
        dz = 1;
      }
      const reach = Math.max(data.size.w, data.size.d) / 2 + animal.breed.length * 0.35;
      const up = animal.breed.moves === "walks" ? 0 : data.size.h * 0.5;
      setVec3(out, item.x + dx * reach, this.floorY + up, item.z + dz * reach);
    }
    return this.keepInside(animal, out);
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
    if (animal.breed.moves === "walks") point.y = Math.max(this.floorY, point.y);
    return point;
  }

  /** Moves food, toys and pets; spoils old food. Runs every simulation step. */
  /**
   * Pushes a walking pet out of solid furniture it would walk into (a dog
   * house, a sofa); low things (rugs, bowls, toys) it walks over, and a pet up
   * in the air above something passes over it.
   */
  keepOutOfFurniture(animal: Animal, point: Vec3): void {
    const radius = animal.breed.length * animal.size * 0.35;
    for (const item of this.layout.items) {
      const data = item.data;
      if (data.zone !== "floor" || data.placement !== "grid" || data.size.h < 0.3) continue;
      if (point.y - this.floorY > data.size.h * 0.9) continue;
      // Half its size along x and z (worked out here, so nothing is made every step).
      const sideways = quarterTurns(item.turn) % 2 === 1;
      const hw = (sideways ? data.size.d : data.size.w) / 2;
      const hd = (sideways ? data.size.w : data.size.d) / 2;
      const dx = point.x - item.x;
      const dz = point.z - item.z;
      const ox = hw + radius - Math.abs(dx);
      const oz = hd + radius - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      // Out the nearest side.
      if (ox < oz) point.x += Math.sign(dx || 1) * ox;
      else point.z += Math.sign(dz || 1) * oz;
    }
  }

  step(dt: number, ctx: StepContext): void {
    this.syncLayout();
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
    if (this.physics.hasBodies) {
      // Pets on the floor push the balls they walk into.
      this.physics.clearPushers();
      for (const animal of this.animals) {
        if (!animal.alive || animal.away || animal.breed.moves !== "walks") continue;
        const p = animal.position;
        const q = animal.previous;
        this.physics.addPusher(
          p.x,
          p.z,
          animal.breed.length * animal.size * PUSH_RADIUS,
          (p.x - q.x) / dt,
          (p.z - q.z) / dt,
        );
      }
      this.physics.step(dt);
    }
  }

  /** Food sinks in water; on land it just lies there. */
  protected moveFood(_food: Food, _dt: number): void {}

  /** Mess and needs, a few times a second. */
  updateNeeds(dt: number, ctx: StepContext): void {
    let mess = 0;
    for (const animal of this.animals) {
      if (animal.alive && !animal.away) mess += animal.breed.mess * this.messScale(animal);
    }
    this.dirt = Math.min(1, this.dirt + (mess / ctx.cycle) * dt);
    this.updateConditions(dt, ctx);
    for (const animal of this.animals) animal.updateNeeds(dt, ctx);

    const dirty = this.soiling > DIRT_NOTICE;
    if (dirty !== this.#dirtyShown) {
      this.#dirtyShown = dirty;
      ctx.events.push({ type: "habitat", habitatId: this.id, name: this.name, dirty });
    }
  }

  /** Subclasses update their conditions (a tank's water chemistry). */
  protected updateConditions(_dt: number, _ctx: StepContext): void {}

  /** Adds dirt (a shedding coat leaves fur about). */
  soil(amount: number): void {
    if (amount > 0) this.dirt = Math.min(1, this.dirt + amount);
  }

  /**
   * How loudly this habitat asks for attention: 0 nothing, 1 a first sign,
   * 2 something is harming a pet, 3 a pet is sick or dying.
   */
  get attention(): number {
    const soiling = this.soiling;
    let level = soiling > DIRT_HARM ? 2 : soiling > DIRT_NOTICE ? 1 : 0;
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
    const layout = this.layout.toJSON();
    const json: HabitatJSON = {
      id: this.id,
      kind: this.kind,
      preset: this.preset.id,
      size: this.#sizeTier.id,
      items: layout.items,
    };
    if (layout.surfaces) json.surfaces = layout.surfaces;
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
    this.layout.restore({ items: json.items, surfaces: json.surfaces }, itemData);
    this.dirt = json.dirt ?? 0;
    const food = json.food ?? [];
    for (let i = 0, slot = 0; i + 4 < food.length && slot < this.food.length; i += 5, slot++) {
      const f = this.food[slot] as Food;
      f.place(food[i] ?? 0, food[i + 1] ?? 0, food[i + 2] ?? 0, food[i + 3] ?? 0);
      f.age = food[i + 4] ?? 0;
    }
    this.cell = { q: json.at?.[0] ?? 0, r: json.at?.[1] ?? 0 };
    this.#dirtyShown = this.soiling > DIRT_NOTICE;
  }
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

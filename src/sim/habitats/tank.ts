import { itemData } from "../../content/items/index.ts";
import { WATER } from "../../content/water.ts";
import type { GearId } from "../build/item.ts";
import { makeItem } from "../build/item.ts";
import { type Room, findSpot } from "../build/placement.ts";
import type { Animal } from "../entities/animal.ts";
import type { Feature, SizeUnit } from "../entities/breed.ts";
import type { Food } from "../entities/food.ts";
import type { Random } from "../random.ts";
import type { StepContext } from "../step.ts";
import type { Vec3 } from "../vec.ts";
import {
  Habitat,
  type HabitatJSON,
  type HabitatKind,
  type HabitatPreset,
  type HabitatSize,
  clamp,
} from "./habitat.ts";

/** A tank size (content/habitats/tanks.ts): real sizes in gallons and liters. */
export type TankSize = HabitatSize & {
  gallons: number;
  liters: number;
  shape: "bowl" | "box";
};

export type TankGear = { heater: boolean; filter: boolean };

/** Temperature a heater holds the water at, and the room's (°C). */
export const HEATER_TEMP = 26;
export const ROOM_TEMP = 21;
/** Depth of sand or gravel on the bottom, as a share of the tank's height. */
const SUBSTRATE = 0.1;
/** How full of water the tank is (a bowl is filled lower, where it's widest). */
const WATER_LEVEL = { bowl: 0.78, box: 0.9 } as const;
/** How fast food sinks, in meters per second. */
const SINK_SPEED = 0.03;
/** A bowl's floor radius for items and fish, as a share of its width. */
const BOWL_RADIUS = 0.42;

/** Water test results, in ppm (parts per million). */
export type WaterTest = { ammonia: number; nitrite: number; nitrate: number };

/**
 * A glass tank. Its water level decides what it is (all water: an aquarium).
 *
 * Water works the way it does in real life, kept simple (see content/water.ts):
 * fish waste and rotting leftovers make ammonia, which is toxic. A filter's
 * bacteria turn ammonia into nitrite (also toxic) and nitrite into nitrate,
 * which is far less harmful but builds up until a partial water change
 * removes some. Live plants take up a little nitrate. A new filter takes time
 * to grow its bacteria (to "cycle"). A bigger tank dilutes everything.
 * Gear (a heater, a filter) is placed in the tank like any other item.
 */
export class Tank extends Habitat {
  /** 0 (terrarium) to 1 (aquarium). Only aquariums exist for now. */
  readonly waterLevel = 1;
  /** Dissolved in the water, in ppm. */
  ammonia = 0;
  nitrite = 0;
  nitrate = 0;
  /** How grown the filter's good bacteria are: 0 (a new filter) to 1 (cycled). */
  bacteria = 1;
  readonly #gear: TankGear = { heater: false, filter: false };
  #plants = 0;

  constructor(
    id: string,
    preset: HabitatPreset,
    size: TankSize,
    gear: TankGear = { heater: false, filter: false },
    name?: string,
  ) {
    super(id, preset, size, name);
    if (gear.heater) this.addGear("heater");
    if (gear.filter) this.addGear("filter");
  }

  get tankSize(): TankSize {
    return this.sizeTier as TankSize;
  }

  /** Which gear is placed in it right now. */
  get gear(): Readonly<TankGear> {
    this.syncLayout();
    return this.#gear;
  }

  protected override layoutChanged(): void {
    this.#gear.heater = this.layout.hasGear("heater");
    this.#gear.filter = this.layout.hasGear("filter");
    this.#plants = 0;
    for (const item of this.layout.items) this.#plants += item.data.absorbs ?? 0;
  }

  /** Places gear at its usual spot (a heater on the back glass, a filter in the corner). False if there's no room. */
  addGear(gear: Extract<GearId, "heater" | "filter">): boolean {
    const data = itemData(gear);
    const want = gear === "heater" ? -0.2 : 0.28;
    const spot = findSpot(this.room, this.layout.items, data, this.spec.width * want, 0);
    if (!spot) return false;
    this.layout.add(makeItem(this.layout.newId(), data, spot.x, spot.z, spot.turn));
    return true;
  }

  override get room(): Room {
    const bowl = this.tankSize.shape === "bowl";
    return {
      kind: "tank",
      width: this.spec.width,
      depth: this.spec.depth,
      radius: bowl ? this.spec.width * BOWL_RADIUS : 0,
    };
  }

  override get kind(): HabitatKind {
    return "tank";
  }

  override get unit(): SizeUnit {
    return "gal";
  }

  override get features(): readonly Feature[] {
    return this.waterLevel > 0.5 ? ["water", "indoors"] : ["indoors"];
  }

  override temperature(_daylight: number): number {
    return this.gear.heater ? HEATER_TEMP : ROOM_TEMP;
  }

  /** The water test, as the shop's test kit would read it. */
  get test(): WaterTest {
    return { ammonia: this.ammonia, nitrite: this.nitrite, nitrate: this.nitrate };
  }

  /**
   * 1 is clean water, 0 is foul: the worst of ammonia, nitrite and nitrate
   * against the level at which each is as bad as it gets.
   */
  override get waterQuality(): number {
    const worst = Math.max(
      this.ammonia / WATER.worstAmmonia,
      this.nitrite / WATER.worstNitrite,
      this.nitrate / WATER.worstNitrate,
    );
    return clamp(1 - worst, 0, 1);
  }

  /** What the player sees as dirty: waste on the bottom, or the water. */
  override get soiling(): number {
    return Math.max(this.dirt, 1 - this.waterQuality);
  }

  /** A partial water change: swaps `share` of the water for fresh, conditioned water. */
  changeWater(share: number): void {
    const keep = 1 - clamp(share, 0, 1);
    this.ammonia *= keep;
    this.nitrite *= keep;
    this.nitrate *= keep;
  }

  protected override updateConditions(dt: number, ctx: StepContext): void {
    const days = dt / ctx.cycle;
    // Fish waste and rotting leftovers make ammonia; a bigger tank dilutes it.
    let waste = 0;
    for (const animal of this.animals) {
      if (animal.alive) {
        waste +=
          (animal.breed.mess * animal.breed.space.comfortable * animal.spaceScale) / this.size;
      }
    }
    const rot = (this.dirt * WATER.ammoniaPerDirt * 5) / this.size;
    this.ammonia += (waste * WATER.ammoniaPerMess + rot) * days;
    if (this.#gear.filter) {
      // Bacteria grow in a new filter while there's ammonia to feed them.
      if (this.bacteria < 1) this.bacteria = Math.min(1, this.bacteria + days / WATER.daysToCycle);
      const toNitrite = Math.min(this.ammonia, this.ammonia * WATER.convert * this.bacteria * days);
      this.ammonia -= toNitrite;
      this.nitrite += toNitrite;
      const toNitrate = Math.min(this.nitrite, this.nitrite * WATER.convert * this.bacteria * days);
      this.nitrite -= toNitrate;
      this.nitrate += toNitrate * WATER.nitratePerNitrite;
    }
    if (this.#plants > 0) this.nitrate *= Math.max(0, 1 - this.#plants * days);
  }

  override toJSON(): HabitatJSON {
    const json = super.toJSON();
    if (this.ammonia || this.nitrite || this.nitrate || this.bacteria !== 1) {
      json.water = [this.ammonia, this.nitrite, this.nitrate];
      if (this.bacteria !== 1) json.water.push(this.bacteria);
    }
    return json;
  }

  override restore(json: HabitatJSON): void {
    const water = json.water ?? [];
    this.ammonia = water[0] ?? 0;
    this.nitrite = water[1] ?? 0;
    this.nitrate = water[2] ?? 0;
    this.bacteria = water[3] ?? 1;
    super.restore(json);
  }

  override get floorY(): number {
    return this.spec.height * SUBSTRATE;
  }

  /** Height of the water's surface. */
  get waterTop(): number {
    return this.spec.height * WATER_LEVEL[this.tankSize.shape];
  }

  override messScale(animal: Animal): number {
    // A filter catches some of the waste before it settles.
    const filter = this.#gear.filter ? 0.4 : 1;
    return (filter * animal.breed.space.comfortable) / this.size;
  }

  override get spoilAfter(): number {
    return 90;
  }

  override get spoilDirt(): number {
    return 0.5 * Math.min(1, 15 / this.size);
  }

  override dropY(): number {
    return this.waterTop;
  }

  protected override keepFoodInside(food: Food): void {
    if (this.tankSize.shape !== "bowl") return;
    const radius = this.spec.width * 0.4;
    const distance = Math.hypot(food.x, food.z);
    if (distance > radius) {
      food.x *= radius / distance;
      food.z *= radius / distance;
    }
  }

  protected override moveFood(food: Food, dt: number): void {
    // Flakes float a moment, then sink to the bottom.
    if (food.age > 3) food.y = Math.max(this.floorY, food.y - SINK_SPEED * dt);
  }

  override randomSpot(animal: Animal, random: Random, out: Vec3): Vec3 {
    super.randomSpot(animal, random, out);
    out.y = random.range(this.floorY, this.waterTop);
    return this.keepInside(animal, out);
  }

  override keepInside(animal: Animal, point: Vec3): Vec3 {
    const margin = animal.breed.length * 0.6;
    const hw = Math.max(0, this.spec.width / 2 - margin);
    const hd = Math.max(0, this.spec.depth / 2 - margin);
    point.x = clamp(point.x, -hw, hw);
    point.z = clamp(point.z, -hd, hd);
    if (this.tankSize.shape === "bowl") {
      // A round bowl: stay inside its circle.
      const radius = Math.max(0, this.spec.width * BOWL_RADIUS - margin);
      const distance = Math.hypot(point.x, point.z);
      if (distance > radius) {
        point.x *= radius / distance;
        point.z *= radius / distance;
      }
    }
    const bottom = this.floorY + animal.breed.length * 0.3;
    point.y = clamp(point.y, bottom, Math.max(bottom, this.waterTop - animal.breed.length * 0.25));
    return point;
  }
}

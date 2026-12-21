import type { Animal } from "../entities/animal.ts";
import type { Feature, SizeUnit } from "../entities/breed.ts";
import type { Food } from "../entities/food.ts";
import type { Random } from "../random.ts";
import type { Vec3 } from "../vec.ts";
import {
  type DecorSpec,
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

/**
 * A glass tank. Its water level decides what it is (all water: an aquarium).
 * Water quality falls as fish make waste and food spoils; a filter slows that
 * and a bigger tank dilutes it. A heater keeps tropical fish warm.
 */
export class Tank extends Habitat {
  readonly gear: TankGear;
  /** 0 (terrarium) to 1 (aquarium). Only aquariums exist in the prototype. */
  readonly waterLevel = 1;

  constructor(
    id: string,
    preset: HabitatPreset,
    size: TankSize,
    gear: TankGear = { heater: false, filter: false },
    name?: string,
  ) {
    super(id, preset, size, name);
    this.gear = { ...gear };
    this.relayOut();
  }

  get tankSize(): TankSize {
    return this.sizeTier as TankSize;
  }

  /** Adds a heater or a filter (bought in the shop). */
  addGear(item: keyof TankGear): void {
    this.gear[item] = true;
    this.relayOut();
  }

  /** The layout, plus its gear where it can be seen (a heater on the back glass, a filter in the corner). */
  protected override relayOut(): void {
    super.relayOut();
    if (!this.gear) return; // the base constructor lays out before the gear is set
    const { width, depth } = this.spec;
    const gear: DecorSpec[] = [];
    const scale = clamp(0.4 + 0.33 * width, 0.55, 1);
    if (this.gear.heater) gear.push({ item: "heater", x: -width * 0.2, z: -depth * 0.28 });
    if (this.gear.filter) gear.push({ item: "filter", x: width * 0.28, z: -depth * 0.2, scale });
    if (gear.length > 0) this.spec = { ...this.spec, decor: [...this.spec.decor, ...gear] };
  }

  override toJSON(): HabitatJSON {
    const json = super.toJSON();
    if (this.gear.heater) json.heater = true;
    if (this.gear.filter) json.filter = true;
    return json;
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

  /** 1 is clean water, 0 is foul. */
  get waterQuality(): number {
    return this.cleanliness;
  }

  override get floorY(): number {
    return this.spec.height * SUBSTRATE;
  }

  /** Height of the water's surface. */
  get waterTop(): number {
    return this.spec.height * WATER_LEVEL[this.tankSize.shape];
  }

  override messScale(animal: Animal): number {
    const filter = this.gear.filter ? 0.4 : 1;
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
      const radius = Math.max(0, this.spec.width * 0.42 - margin);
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

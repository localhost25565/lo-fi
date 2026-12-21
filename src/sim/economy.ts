import { ALLOWANCE } from "../content/economy.ts";
import type { DayNight } from "./clock.ts";
import type { Habitat } from "./habitats/habitat.ts";
import type { Random } from "./random.ts";

/** Coins: what the allowance pays and the shop takes. Whole coins only. */
export class Wallet {
  #coins: number;

  constructor(coins = 0) {
    this.#coins = Math.max(0, Math.floor(coins));
  }

  get coins(): number {
    return this.#coins;
  }

  canAfford(price: number): boolean {
    return price <= this.#coins;
  }

  earn(amount: number): void {
    if (amount > 0) this.#coins += Math.floor(amount);
  }

  /** Takes the price if there's enough; false (and nothing taken) if not. */
  spend(price: number): boolean {
    if (!(price >= 0) || price > this.#coins) return false;
    this.#coins -= Math.floor(price);
    return true;
  }

  toJSON(): number {
    return this.#coins;
  }
}

/** Supplies the player owns: food portions by kind ("food:dog"), medicine… by item id. */
export class Inventory {
  #items = new Map<string, number>();

  count(id: string): number {
    return this.#items.get(id) ?? 0;
  }

  add(id: string, amount: number): void {
    if (amount > 0) this.#items.set(id, this.count(id) + amount);
  }

  /** Uses one; false if there's none left. */
  use(id: string): boolean {
    const left = this.count(id);
    if (left <= 0) return false;
    if (left === 1) this.#items.delete(id);
    else this.#items.set(id, left - 1);
    return true;
  }

  /** Only what's owned is saved. */
  toJSON(): Record<string, number> {
    return Object.fromEntries([...this.#items].sort(([a], [b]) => a.localeCompare(b)));
  }

  static fromJSON(json: Record<string, number>): Inventory {
    const inventory = new Inventory();
    for (const [id, count] of Object.entries(json)) {
      if (count > 0 && Number.isFinite(count)) inventory.add(id, count);
    }
    return inventory;
  }
}

export type AllowanceJSON = { next: number; pets?: number; homes?: number; time?: number };

/** A pet's care score and a habitat's cleanliness score, per the allowance data. */
export function cleanScore(cleanliness: number): number {
  const { dirtyBelow } = ALLOWANCE;
  return Math.max(0, Math.min(1, (cleanliness - dirtyBelow) / (1 - dirtyBelow)));
}

/**
 * The allowance: once a game day the parents come at a random (seeded) time
 * between morning and afternoon, and pay for how well the pets were looked
 * after since they last came (see ALLOWANCE in content/economy.ts).
 * While the game is closed nothing advances, so nothing is paid or missed.
 */
export class Allowance {
  /** Game time the parents come next. */
  next: number;
  /** Time-weighted sums of care since the last payday. */
  #pets = 0;
  #homes = 0;
  #time = 0;

  constructor(next: number) {
    this.next = next;
  }

  /** A time between morning and afternoon on game day `day`. */
  static pickTime(dayNight: DayNight, day: number, random: Random): number {
    const hour = random.range(ALLOWANCE.earliestHour, ALLOWANCE.latestHour);
    return dayNight.timeAt(day, hour);
  }

  /** The first payday of a new game: today if there's still time, else tomorrow. */
  static start(dayNight: DayNight, time: number, random: Random): Allowance {
    const day = dayNight.day(time);
    let next = Allowance.pickTime(dayNight, day, random);
    if (next <= time) next = Allowance.pickTime(dayNight, day + 1, random);
    return new Allowance(next);
  }

  /** Notes how the pets and homes are doing, over `dt` seconds. */
  sample(habitats: readonly Habitat[], dt: number): void {
    let pets = 0;
    let homes = 0;
    for (const habitat of habitats) {
      let living = 0;
      for (const animal of habitat.animals) {
        if (!animal.alive) continue;
        living++;
        pets += ALLOWANCE.petScore[animal.state];
      }
      if (living > 0) homes += cleanScore(habitat.cleanliness);
    }
    this.#pets += pets * dt;
    this.#homes += homes * dt;
    this.#time += dt;
  }

  /** What the parents would pay now, and the care behind it (0 to 1). */
  amount(habitats: readonly Habitat[]): { amount: number; care: number } {
    let petsNow = 0;
    let homesNow = 0;
    for (const habitat of habitats) {
      let living = 0;
      for (const animal of habitat.animals) if (animal.alive) living++;
      petsNow += living;
      if (living > 0) homesNow++;
    }
    const pets = this.#time > 0 ? this.#pets / this.#time : petsNow;
    const homes = this.#time > 0 ? this.#homes / this.#time : homesNow;
    const amount = Math.round(
      ALLOWANCE.base + ALLOWANCE.perPet * pets + ALLOWANCE.perHabitat * homes,
    );
    const best = ALLOWANCE.perPet * petsNow + ALLOWANCE.perHabitat * homesNow;
    const care =
      best > 0 ? Math.min(1, (ALLOWANCE.perPet * pets + ALLOWANCE.perHabitat * homes) / best) : 1;
    return { amount, care };
  }

  /**
   * If the parents are due, works out the pay, starts counting again and picks
   * tomorrow's time. Returns null if they aren't due yet.
   */
  collect(
    time: number,
    habitats: readonly Habitat[],
    dayNight: DayNight,
    random: Random,
  ): { amount: number; care: number } | null {
    if (time < this.next) return null;
    const pay = this.amount(habitats);
    this.#pets = 0;
    this.#homes = 0;
    this.#time = 0;
    this.next = Allowance.pickTime(dayNight, dayNight.day(this.next) + 1, random);
    return pay;
  }

  toJSON(): AllowanceJSON {
    const json: AllowanceJSON = { next: this.next };
    if (this.#time > 0) {
      json.pets = this.#pets;
      json.homes = this.#homes;
      json.time = this.#time;
    }
    return json;
  }

  static fromJSON(json: AllowanceJSON): Allowance {
    const allowance = new Allowance(json.next);
    allowance.#pets = json.pets ?? 0;
    allowance.#homes = json.homes ?? 0;
    allowance.#time = json.time ?? 0;
    return allowance;
  }
}

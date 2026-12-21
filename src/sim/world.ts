import { checkName } from "../../shared/nameFilter.ts";
import { BREEDS } from "../content/animals/index.ts";
import { NEW_HABITAT, preset as findPreset } from "../content/habitats/presets.ts";
import { HABITAT_SIZES, nextSize } from "../content/habitats/sizes.ts";
import { XP } from "../content/progress.ts";
import { CARE_ITEMS, FOODS, TANK_GEAR } from "../content/shop/catalog.ts";
import { updateBreeding } from "./breeding.ts";
import { clean as cleanHabitat, feed as feedFood } from "./care.ts";
import { DayNight, type DayNightOptions } from "./clock.ts";
import { Allowance, type AllowanceJSON, Inventory, Wallet } from "./economy.ts";
import { Animal, type AnimalJSON } from "./entities/animal.ts";
import type { Kind, Sex } from "./entities/breed.ts";
import { createHabitat, habitatFromJSON } from "./habitats/factory.ts";
import type { Habitat, HabitatJSON, HabitatKind } from "./habitats/habitat.ts";
import { Tank, type TankGear } from "./habitats/tank.ts";
import { type Cell, canPlace } from "./home/home.ts";
import { Player, type PlayerJSON } from "./player.ts";
import { Progress, type ProgressJSON } from "./progress/progress.ts";
import { Random } from "./random.ts";
import type { StepContext, WorldEvent } from "./step.ts";

/** Needs and health update this often (seconds): a few times a second, not every step. */
export const NEEDS_INTERVAL = 0.25;

/** Why a shop purchase or player action didn't happen. */
export type FailReason =
  | "price"
  | "name"
  | "full"
  | "too-small"
  | "wrong-home"
  | "wrong-unit"
  | "biggest"
  | "has-gear"
  | "not-tank"
  | "not-sick"
  | "none-left"
  | "not-ready"
  | "cell"
  | "unknown";

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; reason: FailReason };

/** What happened when the player tried to feed. */
export type FeedResult = "fed" | "full" | "no-food" | "no-pets";

/** The saved form of the whole game state (save/ wraps it with a version). */
export type WorldJSON = {
  /** Game time in seconds. */
  time?: number;
  /** State of the seeded random. */
  random: number;
  /** Next id number to hand out. */
  nextId: number;
  coins?: number;
  items?: Record<string, number>;
  progress?: ProgressJSON;
  /** The player's name, look and onboarding (added in save version 2). */
  player?: PlayerJSON;
  allowance: AllowanceJSON;
  habitats: HabitatJSON[];
  pets: AnimalJSON[];
};

const fail = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });
const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });

/**
 * The whole game: every habitat and pet, game time, the seeded random, the
 * wallet, supplies, XP and the allowance. `step(dt)` updates everything; every
 * player action (feed, clean, buy…) goes through here.
 * Imports nothing from the renderer, the UI or the browser.
 */
export class World {
  random: Random;
  readonly dayNight: DayNight;
  readonly habitats: Habitat[] = [];
  /** News for the UI since it last read them (it empties the list). */
  readonly events: WorldEvent[] = [];
  readonly wallet: Wallet;
  readonly inventory: Inventory;
  readonly progress: Progress;
  player = new Player();
  allowance: Allowance;
  /** Game time in seconds. */
  time = 0;
  #needsTimer = 0;
  #nextId = 1;
  #ctx: StepContext;

  constructor(seed: number, dayNight: DayNightOptions = {}) {
    this.random = new Random(seed);
    this.dayNight = new DayNight(dayNight);
    this.wallet = new Wallet();
    this.inventory = new Inventory();
    this.progress = new Progress();
    this.allowance = Allowance.start(this.dayNight, 0, this.random);
    this.#ctx = {
      time: 0,
      cycle: this.dayNight.cycle,
      night: false,
      daylight: 1,
      random: this.random,
      events: this.events,
      xp: 0,
    };
    this.#updateContext();
  }

  /** A fresh id for a pet or habitat. */
  newId(prefix: string): string {
    return `${prefix}${this.#nextId++}`;
  }

  addHabitat(habitat: Habitat): Habitat {
    this.habitats.push(habitat);
    return habitat;
  }

  habitat(id: string): Habitat | undefined {
    return this.habitats.find((habitat) => habitat.id === id);
  }

  animal(id: string): Animal | undefined {
    for (const habitat of this.habitats) {
      for (const animal of habitat.animals) if (animal.id === id) return animal;
    }
    return undefined;
  }

  get isNight(): boolean {
    return this.#ctx.night;
  }

  get daylight(): number {
    return this.#ctx.daylight;
  }

  /** Advances the world by `dt` seconds (one fixed step). */
  step(dt: number): void {
    this.time += dt;
    this.#updateContext();
    const ctx = this.#ctx;
    for (const habitat of this.habitats) habitat.step(dt, ctx);
    this.#needsTimer += dt;
    while (this.#needsTimer >= NEEDS_INTERVAL) {
      this.#needsTimer -= NEEDS_INTERVAL;
      for (const habitat of this.habitats) {
        habitat.updateNeeds(NEEDS_INTERVAL, ctx);
        updateBreeding(habitat, NEEDS_INTERVAL, ctx, () => this.newId("p"));
      }
      this.allowance.sample(this.habitats, NEEDS_INTERVAL);
    }
    const pay = this.allowance.collect(this.time, this.habitats, this.dayNight, this.random);
    if (pay) {
      this.wallet.earn(pay.amount);
      this.events.push({ type: "allowance", amount: pay.amount, care: pay.care });
    }
    if (ctx.xp > 0) {
      this.#earnXp(ctx.xp);
      ctx.xp = 0;
    }
  }

  #earnXp(amount: number): void {
    const before = this.progress.habitatsUnlocked;
    const levels = this.progress.earn(amount);
    if (levels > 0) {
      this.events.push({
        type: "level",
        level: this.progress.level,
        newHabitat: this.progress.habitatsUnlocked > before,
      });
    }
  }

  /** The food the pets in a habitat eat (by the first living pet's kind). */
  foodKind(habitat: Habitat): Kind | null {
    for (const animal of habitat.animals) if (animal.alive) return animal.breed.kind;
    return null;
  }

  /** Feed: one portion of the right food at (x, z), from the player's supplies. */
  feed(habitatId: string, x: number, z: number): FeedResult {
    const habitat = this.habitat(habitatId);
    const kind = habitat ? this.foodKind(habitat) : null;
    if (!habitat || !kind) return "no-pets";
    const id = FOODS[kind].id;
    if (this.inventory.count(id) <= 0) return "no-food";
    if (!feedFood(habitat, x, z)) return "full";
    this.inventory.use(id);
    return "fed";
  }

  /** Clean: scrubbing `distance` meters in a habitat. Cleaning a dirty home earns XP. */
  clean(habitatId: string, distance: number): void {
    const habitat = this.habitat(habitatId);
    if (!habitat) return;
    const before = habitat.dirt;
    cleanHabitat(habitat, distance);
    const removed = before - habitat.dirt;
    if (removed > 0) this.#earnXp(removed * XP.perFullClean);
  }

  /** Makes a pet of a breed and puts it in a habitat at a random spot. */
  adopt(habitat: Habitat, animal: Animal): Animal {
    habitat.add(animal);
    const spot = { x: 0, y: 0, z: 0 };
    habitat.randomSpot(animal, this.random, spot);
    animal.placeAt(spot.x, spot.y, spot.z);
    animal.heading = this.random.range(-Math.PI, Math.PI);
    animal.previousHeading = animal.heading;
    animal.settleSigns();
    return animal;
  }

  // ---------- The shop ----------

  /** Whether a pet of a breed can be bought for a habitat (price, size and room). */
  canBuyPet(breedId: string, habitatId: string): Result {
    const breed = BREEDS[breedId];
    const habitat = this.habitat(habitatId);
    if (!breed || !habitat) return fail("unknown");
    const check = habitat.canHouse(breed);
    if (!check.ok) return fail(check.reason);
    if (!this.wallet.canAfford(breed.price)) return fail("price");
    return ok(undefined);
  }

  /** Buys a pet, names it (through the name filter) and brings it home. */
  buyPet(breedId: string, habitatId: string, name: string, sex: Sex): Result<Animal> {
    const can = this.canBuyPet(breedId, habitatId);
    if (!can.ok) return can;
    const named = checkName(name);
    if (!named.ok) return fail("name");
    const breed = BREEDS[breedId];
    const habitat = this.habitat(habitatId);
    if (!breed || !habitat || !this.wallet.spend(breed.price)) return fail("price");
    const animal = new Animal(
      this.newId("p"),
      named.name,
      breed,
      Animal.randomPersonality(this.random),
      { sex, thinkOffset: this.random.next() },
    );
    return ok(this.adopt(habitat, animal));
  }

  /** Buys a bag of food for a kind of pet. */
  buyFood(kind: Kind): Result {
    const food = FOODS[kind];
    if (!this.wallet.spend(food.price)) return fail("price");
    this.inventory.add(food.id, food.portions);
    return ok(undefined);
  }

  /** Buys a care item (medicine). */
  buyItem(itemId: string): Result {
    const item = CARE_ITEMS.find((i) => i.id === itemId);
    if (!item) return fail("unknown");
    if (!this.wallet.spend(item.price)) return fail("price");
    this.inventory.add(item.id, 1);
    return ok(undefined);
  }

  /** Upgrades a habitat to its next size. */
  buyUpgrade(habitatId: string): Result {
    const habitat = this.habitat(habitatId);
    if (!habitat) return fail("unknown");
    const next = nextSize(habitat.sizeTier);
    if (!next) return fail("biggest");
    if (!this.wallet.spend(next.price)) return fail("price");
    habitat.resize(next);
    return ok(undefined);
  }

  /** Adds a heater or filter to a tank. */
  buyGear(habitatId: string, gearId: keyof TankGear): Result {
    const habitat = this.habitat(habitatId);
    const item = TANK_GEAR.find((g) => g.id === gearId);
    if (!habitat || !item) return fail("unknown");
    if (!(habitat instanceof Tank)) return fail("not-tank");
    if (habitat.gear[gearId]) return fail("has-gear");
    if (!this.wallet.spend(item.price)) return fail("price");
    habitat.addGear(gearId);
    return ok(undefined);
  }

  // ---------- Care and pets ----------

  /** Gives a sick pet a dose of medicine from the player's supplies. */
  giveMedicine(petId: string): Result {
    const animal = this.animal(petId);
    if (!animal) return fail("unknown");
    if (animal.state !== "sick" && animal.state !== "dying") return fail("not-sick");
    if (!this.inventory.use("medicine")) return fail("none-left");
    animal.giveMedicine();
    this.#earnXp(XP.medicine);
    return ok(undefined);
  }

  /** Renames a pet (babies are named by the player), through the name filter. */
  renamePet(petId: string, name: string): Result<string> {
    const animal = this.animal(petId);
    if (!animal) return fail("unknown");
    const named = checkName(name);
    if (!named.ok) return fail("name");
    animal.name = named.name;
    return ok(named.name);
  }

  // ---------- The home map ----------

  /** The cells the habitats sit in on the home map. */
  get usedCells(): Cell[] {
    return this.habitats.map((habitat) => habitat.cell);
  }

  /** Adds a new, smallest habitat of a kind in a free cell, using an unlock earned by leveling up. */
  addNewHabitat(kind: HabitatKind, cell: Cell): Result<Habitat> {
    if (this.progress.habitatsReady <= 0) return fail("not-ready");
    if (!canPlace(this.usedCells, cell)) return fail("cell");
    const start = NEW_HABITAT[kind];
    const size = HABITAT_SIZES[kind][0];
    if (!size) return fail("unknown");
    const taken = new Set(this.habitats.map((h) => h.name));
    let name = start.name;
    for (let n = 2; taken.has(name); n++) name = `${start.name} ${n}`;
    const habitat = createHabitat(this.newId("h"), findPreset(start.preset), size, name);
    habitat.cell = { q: cell.q, r: cell.r };
    this.addHabitat(habitat);
    this.progress.habitatsAdded++;
    return ok(habitat);
  }

  #updateContext(): void {
    const ctx = this.#ctx;
    ctx.time = this.time;
    ctx.night = this.dayNight.isNight(this.time);
    ctx.daylight = this.dayNight.daylight(this.time);
  }

  // ---------- Saving ----------

  /**
   * The game state, compact and normalized: pets and habitats each stored once,
   * pets pointing to their habitat by id; breeds, layouts and sizes by id only;
   * defaults left out.
   */
  toJSON(): WorldJSON {
    const json: WorldJSON = {
      random: this.random.toJSON().state,
      nextId: this.#nextId,
      allowance: this.allowance.toJSON(),
      habitats: this.habitats.map((habitat) => habitat.toJSON()),
      pets: this.habitats.flatMap((habitat) => habitat.animals.map((animal) => animal.toJSON())),
    };
    if (this.time !== 0) json.time = this.time;
    if (this.wallet.coins !== 0) json.coins = this.wallet.coins;
    const items = this.inventory.toJSON();
    if (Object.keys(items).length > 0) json.items = items;
    const progress = this.progress.toJSON();
    if (Object.keys(progress).length > 0) json.progress = progress;
    const player = this.player.toJSON();
    if (Object.keys(player).length > 0) json.player = player;
    return json;
  }

  static fromJSON(json: WorldJSON, dayNight: DayNightOptions = {}): World {
    const world = new World(0, dayNight);
    world.random = Random.fromJSON({ state: json.random });
    world.#ctx.random = world.random;
    world.#nextId = json.nextId;
    world.time = json.time ?? 0;
    world.wallet.earn(json.coins ?? 0);
    for (const [id, count] of Object.entries(json.items ?? {})) world.inventory.add(id, count);
    const progress = Progress.fromJSON(json.progress ?? {});
    world.progress.earn(progress.xp);
    world.progress.habitatsAdded = progress.habitatsAdded;
    world.player = Player.fromJSON(json.player);
    world.allowance = Allowance.fromJSON(json.allowance);
    for (const habitatJson of json.habitats) world.addHabitat(habitatFromJSON(habitatJson));
    let index = 0;
    for (const petJson of json.pets) {
      const breed = BREEDS[petJson.breed];
      const habitat = world.habitat(petJson.habitat);
      if (!breed) throw new Error(`save: no breed ${petJson.breed}`);
      if (!habitat) throw new Error(`save: pet ${petJson.id} has no habitat ${petJson.habitat}`);
      const animal = Animal.fromJSON(petJson, breed, (index++ * 0.13) % 1);
      // Restore directly: a saved home may be cramped, and the pet already lives there.
      habitat.animals.push(animal);
      animal.habitat = habitat;
    }
    // Signs as they were, without making news about them again.
    for (const habitat of world.habitats)
      for (const animal of habitat.animals) animal.settleSigns();
    world.#updateContext();
    return world;
  }
}

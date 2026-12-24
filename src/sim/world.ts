import { checkName } from "../../shared/nameFilter.ts";
import { BREEDS } from "../content/animals/index.ts";
import { NEW_HABITAT, preset as findPreset } from "../content/habitats/presets.ts";
import { HABITAT_SIZES, nextSize } from "../content/habitats/sizes.ts";
import { XP } from "../content/progress.ts";
import { CARE } from "../content/care.ts";
import { WATER } from "../content/water.ts";
import { ITEMS, itemData } from "../content/items/index.ts";
import { CARE_ITEMS, FOODS } from "../content/shop/catalog.ts";
import { SURFACES } from "../content/surfaces/index.ts";
import { type Item, makeItem } from "./build/item.ts";
import { checkPlacement, snap } from "./build/placement.ts";
import { SURFACE_SLOTS } from "./build/surface.ts";
import { updateBreeding } from "./breeding.ts";
import { clean as cleanHabitat, feed as feedFood } from "./care.ts";
import { DayNight, type DayNightOptions } from "./clock.ts";
import { Allowance, type AllowanceJSON, Inventory, Wallet } from "./economy.ts";
import { Animal, type AnimalJSON, type Away } from "./entities/animal.ts";
import type { PetLook } from "./entities/petLook.ts";
import type { Kind, Sex } from "./entities/breed.ts";
import { createHabitat, habitatFromJSON } from "./habitats/factory.ts";
import type { Habitat, HabitatJSON, HabitatKind } from "./habitats/habitat.ts";
import { Tank } from "./habitats/tank.ts";
import { type Cell, canPlace } from "./home/home.ts";
import { Player, type PlayerJSON } from "./player.ts";
import { Progress, type ProgressJSON } from "./progress/progress.ts";
import { Random } from "./random.ts";
import type { StepContext, WorldEvent } from "./step.ts";
import { type TradeGoods, type TradePick, isTradeableItem, petProblem } from "./trade.ts";

/** How many received deliveries a game remembers (enough to never take one twice). */
const RECEIVED_KEEP = 200;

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
  | "outside"
  | "overlap"
  | "unwell"
  | "busy"
  | "not-needed"
  | "baby"
  | "no-home"
  | "trade"
  | "unknown";

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; reason: FailReason };

/** What happened when the player tried to feed. */
export type FeedResult = "fed" | "full" | "no-food" | "no-pets";

/** The inventory key of a placeable item, or of an owned surface. */
export const itemKey = (id: string): string => `item:${id}`;
export const surfaceKey = (id: string): string => `surface:${id}`;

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
  /** Trades received (their delivery keys, newest last), so none is taken twice. */
  received?: string[];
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
  #controlled: Animal | null = null;
  #received: string[] = [];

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
    const controlled = this.#controlled;
    if (controlled && (!controlled.alive || controlled.away || !controlled.habitat)) this.release();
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

  /** Buys a care item (medicine), or a toy or decor item to place in a home. */
  buyItem(itemId: string): Result {
    const care = CARE_ITEMS.find((i) => i.id === itemId);
    const data = care ? undefined : ITEMS[itemId];
    if (!care && !data) return fail("unknown");
    if (!this.wallet.spend(care?.price ?? data?.price ?? 0)) return fail("price");
    this.inventory.add(care ? itemId : itemKey(itemId), 1);
    return ok(undefined);
  }

  /** Buys a wallpaper, floor, ground or tank landscape: owned for good, used in any home of its kind. */
  buySurface(surfaceId: string): Result {
    const surface = SURFACES[surfaceId];
    if (!surface) return fail("unknown");
    if (this.ownsSurface(surfaceId)) return fail("has-gear");
    if (!this.wallet.spend(surface.price)) return fail("price");
    this.inventory.add(surfaceKey(surfaceId), 1);
    return ok(undefined);
  }

  /** Free (default) surfaces are always owned. */
  ownsSurface(surfaceId: string): boolean {
    const surface = SURFACES[surfaceId];
    return !!surface && (surface.price === 0 || this.inventory.count(surfaceKey(surfaceId)) > 0);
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

  /** Buys a heater or filter and puts it in a tank, in the first free spot. */
  buyGear(habitatId: string, gearId: "heater" | "filter"): Result {
    const habitat = this.habitat(habitatId);
    if (!habitat) return fail("unknown");
    if (!(habitat instanceof Tank)) return fail("not-tank");
    if (habitat.gear[gearId]) return fail("has-gear");
    if (!this.wallet.canAfford(itemData(gearId).price)) return fail("price");
    if (!habitat.addGear(gearId)) return fail("full");
    // It had none (has-gear above): a new filter's good bacteria take days to grow.
    if (gearId === "filter") habitat.bacteria = WATER.newFilter;
    this.wallet.spend(itemData(gearId).price);
    return ok(undefined);
  }

  /** A tank with no filter gets one: its good bacteria take days to grow (to cycle). */
  #newFilter(habitat: Habitat): void {
    if (habitat instanceof Tank && !habitat.gear.filter) habitat.bacteria = WATER.newFilter;
  }

  // ---------- Building ----------

  /** Places an owned item in a habitat at (x, z), snapped; takes it from the player's things. */
  placeItem(habitatId: string, itemId: string, x: number, z: number, turn = 0): Result<Item> {
    const habitat = this.habitat(habitatId);
    const data = ITEMS[itemId];
    if (!habitat || !data) return fail("unknown");
    if (this.inventory.count(itemKey(itemId)) <= 0) return fail("none-left");
    const room = habitat.room;
    const spot = snap(room, data, x, z, turn);
    const check = checkPlacement(room, habitat.layout.items, data, spot.x, spot.z, spot.turn);
    if (!check.ok) return fail(check.reason);
    this.inventory.use(itemKey(itemId));
    if (data.gear === "filter") this.#newFilter(habitat);
    const layout = habitat.layout;
    return ok(layout.add(makeItem(layout.newId(), data, spot.x, spot.z, spot.turn)));
  }

  /** Moves (and turns) a placed item, snapped. */
  moveItem(habitatId: string, id: string, x: number, z: number, turn: number): Result<Item> {
    const habitat = this.habitat(habitatId);
    const item = habitat?.layout.find(id);
    if (!habitat || !item) return fail("unknown");
    const room = habitat.room;
    const spot = snap(room, item.data, x, z, turn);
    const check = checkPlacement(
      room,
      habitat.layout.items,
      item.data,
      spot.x,
      spot.z,
      spot.turn,
      item,
    );
    if (!check.ok) return fail(check.reason);
    item.moveTo(spot.x, spot.z, spot.turn);
    habitat.layout.touch();
    return ok(item);
  }

  /** Takes a placed item back into the player's things. */
  storeItem(habitatId: string, id: string): Result {
    const habitat = this.habitat(habitatId);
    const item = habitat?.layout.find(id);
    if (!habitat || !item) return fail("unknown");
    habitat.layout.remove(item);
    this.inventory.add(itemKey(item.data.id), 1);
    return ok(undefined);
  }

  /** Puts an owned surface on its slot in a habitat. */
  setSurface(habitatId: string, surfaceId: string): Result {
    const habitat = this.habitat(habitatId);
    const surface = SURFACES[surfaceId];
    if (!habitat || !surface) return fail("unknown");
    if (!surface.habitats.includes(habitat.kind)) return fail("wrong-home");
    if (!SURFACE_SLOTS[habitat.kind].includes(surface.slot)) return fail("wrong-home");
    if (!this.ownsSurface(surfaceId)) return fail("none-left");
    habitat.layout.setSurface(surface.slot, surface.price === 0 ? null : surfaceId);
    return ok(undefined);
  }

  /** The player flicks a toy (a ball rolls, a swing swings), with a push in m/s. */
  pushItem(habitatId: string, id: string, dx: number, dz: number): Result {
    const habitat = this.habitat(habitatId);
    const body = habitat?.layout.find(id)?.body;
    if (!body) return fail("unknown");
    body.push(dx, Math.hypot(dx, dz) * 0.35, dz);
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

  /** Brushes a pet: `distance` meters of strokes over its coat. Brushing a coat that needs it earns XP. */
  brush(petId: string, distance: number): Result<number> {
    const animal = this.animal(petId);
    const need = animal?.need("grooming");
    if (!animal || !need || !animal.alive) return fail("unknown");
    if (animal.away) return fail("busy");
    const before = need.value;
    need.add(distance * CARE.brushPerMeter);
    const filled = need.value - before;
    if (filled > 0) this.#earnXp(filled * XP.perFullBrush);
    return ok(need.value);
  }

  /**
   * Wipes a pet's eyes with a damp cloth (flat-faced breeds, daily). Each
   * wipe does one eye; wiping eyes that need it earns XP.
   */
  wipeEyes(petId: string): Result<number> {
    const animal = this.animal(petId);
    const need = animal?.need("eyes");
    if (!animal || !need || !animal.alive) return fail("unknown");
    if (animal.away) return fail("busy");
    const before = need.value;
    need.add(CARE.eyeWipe);
    const filled = need.value - before;
    if (filled > 0) this.#earnXp(filled * XP.perFullEyeWipe);
    return ok(need.value);
  }

  /** A partial water change in a tank. Earns XP when the water needed it. */
  changeWater(habitatId: string): Result {
    const habitat = this.habitat(habitatId);
    if (!habitat) return fail("unknown");
    if (!(habitat instanceof Tank)) return fail("not-tank");
    const needed = habitat.waterQuality < 0.9;
    habitat.changeWater(CARE.waterChange);
    if (needed) this.#earnXp(XP.waterChange);
    return ok(undefined);
  }

  /** Takes a dog for a walk, or lets a bird out of its cage for a while. */
  takeOut(petId: string): Result<Away> {
    const animal = this.animal(petId);
    if (!animal || !animal.alive) return fail("unknown");
    const away: Away | null = animal.need("outing")
      ? "outing"
      : animal.need("exercise")
        ? "walk"
        : null;
    if (!away) return fail("unknown");
    if (animal.away) return fail("busy");
    if (animal.state === "sick" || animal.state === "dying") return fail("unwell");
    if (animal.isBaby) return fail("baby");
    if (this.#controlled === animal) this.release();
    const need = animal.need(away === "walk" ? "exercise" : "outing");
    if (need?.isLow || (need?.value ?? 1) < 0.6) this.#earnXp(XP.outing);
    animal.goAway(away, away === "walk" ? CARE.walkSeconds : CARE.outingSeconds);
    return ok(away);
  }

  // ---------- Playing as a pet ----------

  /** The pet the player is playing as, if any. */
  get controlled(): Animal | null {
    return this.#controlled;
  }

  /** The player takes control of a pet (one at a time). */
  control(petId: string): Result<Animal> {
    const animal = this.animal(petId);
    if (!animal || !animal.alive) return fail("unknown");
    if (animal.away) return fail("busy");
    if (this.#controlled && this.#controlled !== animal) this.#controlled.setControlled(false);
    this.#controlled = animal;
    animal.setControlled(true);
    return ok(animal);
  }

  /** Hands the pet back to its own choices. */
  release(): void {
    this.#controlled?.setControlled(false);
    this.#controlled = null;
  }

  /** Steers the controlled pet: (x, z) in its habitat's frame, length up to 1. */
  steer(x: number, z: number): void {
    const animal = this.#controlled;
    if (!animal) return;
    const length = Math.hypot(x, z);
    const scale = length > 1 ? 1 / length : 1;
    animal.steer.x = x * scale;
    animal.steer.z = z * scale;
  }

  /** The controlled pet's special move. */
  special(): void {
    this.#controlled?.special();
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

  /** Changes how a pet looks: its coat, markings and eyes, and what it wears. */
  setPetLook(petId: string, look: PetLook): Result {
    const animal = this.animal(petId);
    if (!animal) return fail("unknown");
    animal.look = look;
    return ok(undefined);
  }

  // ---------- Trading with other players ----------

  /** Whether the player can give these (owns them, and every pet is well enough to go). */
  canGive(pick: TradePick): Result {
    for (const id of pick.pets) {
      const animal = this.animal(id);
      if (!animal) return fail("unknown");
      const problem = petProblem(animal);
      if (problem === "unwell") return fail("unwell");
      if (problem === "busy") return fail("busy");
    }
    if (new Set(pick.pets).size !== pick.pets.length) return fail("unknown");
    for (const [id, count] of Object.entries(pick.items)) {
      if (!isTradeableItem(id)) return fail("trade");
      if (!Number.isInteger(count) || count < 1) return fail("trade");
      if (this.inventory.count(id) < count) return fail("none-left");
    }
    if (!Number.isInteger(pick.coins) || pick.coins < 0) return fail("trade");
    if (!this.wallet.canAfford(pick.coins)) return fail("price");
    return ok(undefined);
  }

  /**
   * Takes what the player gives out of the game (pets leave their homes), as it
   * travels. Nothing is taken unless all of it can be.
   */
  give(pick: TradePick): Result<TradeGoods> {
    const can = this.canGive(pick);
    if (!can.ok) return can;
    const pets: AnimalJSON[] = [];
    for (const id of pick.pets) {
      const animal = this.animal(id);
      if (!animal?.habitat) continue;
      if (this.#controlled === animal) this.release();
      pets.push(animal.toJSON());
      animal.habitat.remove(animal);
    }
    const items: Record<string, number> = {};
    for (const [id, count] of Object.entries(pick.items)) {
      for (let i = 0; i < count; i++) this.inventory.use(id);
      items[id] = count;
    }
    this.wallet.spend(pick.coins);
    return ok({ pets, items, coins: pick.coins });
  }

  /** The best home for a pet of a breed: one with room, comfortable first. */
  homeFor(breedId: string): Habitat | null {
    const breed = BREEDS[breedId];
    if (!breed) return null;
    let cramped: Habitat | null = null;
    for (const habitat of this.habitats) {
      const check = habitat.canHouse(breed);
      if (check.ok && !check.cramped) return habitat;
      if (check.ok) cramped ??= habitat;
    }
    return cramped;
  }

  /** Whether a delivery with this key was already received. */
  hasReceived(key: string): boolean {
    return this.#received.includes(key);
  }

  /**
   * Receives goods from a trade: pets move into homes with room for them (each
   * as it was, with a new id in this game), items and coins are added. With a
   * key, a delivery is taken only once. Nothing is received unless every pet
   * has a home ("no-home": it waits until there's room).
   */
  receive(goods: TradeGoods, key?: string): Result {
    if (key !== undefined && this.hasReceived(key)) return ok(undefined);
    const placed: Animal[] = [];
    for (const json of goods.pets) {
      const breed = BREEDS[json.breed];
      const home = breed ? this.homeFor(json.breed) : null;
      if (!breed || !home) {
        for (const animal of placed) animal.habitat?.remove(animal);
        return fail("no-home");
      }
      const animal = Animal.fromJSON(
        { ...json, id: this.newId("p"), away: undefined, awayLeft: undefined },
        breed,
        this.random.next(),
      );
      placed.push(this.adopt(home, animal));
    }
    this.#addGoods(goods);
    if (key !== undefined) {
      this.#received.push(key);
      if (this.#received.length > RECEIVED_KEEP) this.#received.shift();
    }
    return ok(undefined);
  }

  /**
   * Puts back what `give` took when the trade didn't happen: each pet in the
   * home it came from (or any with room), with its own id.
   */
  takeBack(goods: TradeGoods): void {
    for (const json of goods.pets) {
      const breed = BREEDS[json.breed];
      if (!breed || this.animal(json.id)) continue;
      const home = this.habitat(json.habitat) ?? this.homeFor(json.breed) ?? this.habitats[0];
      if (!home) continue;
      const animal = Animal.fromJSON(json, breed, this.random.next());
      // Back where it lived, even if the home has filled up since.
      home.animals.push(animal);
      animal.habitat = home;
      animal.settleSigns();
    }
    this.#addGoods(goods);
  }

  #addGoods(goods: TradeGoods): void {
    for (const [id, count] of Object.entries(goods.items)) this.inventory.add(id, count);
    this.wallet.earn(goods.coins);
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
    if (this.#received.length > 0) json.received = [...this.#received];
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
    for (const key of json.received ?? []) if (typeof key === "string") world.#received.push(key);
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

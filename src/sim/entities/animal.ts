import { SPECIAL_MOVES } from "../../content/animals/moves.ts";
import type { Item, Offer, UseAction } from "../build/item.ts";
import type { Habitat } from "../habitats/habitat.ts";
import type { Random } from "../random.ts";
import type { StepContext } from "../step.ts";
import { makeTraits } from "../traits/index.ts";
import type { Trait } from "../traits/trait.ts";
import { type Vec3, setVec3, vec3 } from "../vec.ts";
import { MEDICINE } from "../../content/economy.ts";
import { XP } from "../../content/progress.ts";
import type { Breed, Personality, Sex } from "./breed.ts";
import { Entity, type EntityJSON, type LifeState } from "./entity.ts";
import type { Food } from "./food.ts";
import { Need, type NeedId } from "./need.ts";
import {
  type PetLook,
  type PetLookJSON,
  cleanPetLook,
  defaultPetLook,
  petLookFromJSON,
  petLookToJSON,
} from "./petLook.ts";

/** What an animal is doing, for the renderer to show. */
export type Action = "idle" | "move" | "eat" | "sleep" | "play" | "scratch";

/** Out of its habitat with the player: a dog on a walk, a bird out of its cage. */
export type Away = "walk" | "outing";

/** Why a pet being played can't do its special move right now. */
export type ControlLimit = "sick" | "tired" | "hungry";

/** How what a pet does with an item looks. */
const USE_LOOKS: Readonly<Record<UseAction, Action>> = {
  play: "play",
  climb: "play",
  scratch: "scratch",
  hide: "idle",
  watch: "idle",
};
/** A pet goes to use an item when a need the item meets falls below this. */
const WANT_ITEM = 0.6;
/** Most seconds spent at an item in one go. */
const USE_SECONDS = 14;
/** How hard a pet bats a ball, as a share of its running speed (meters a second). */
const KICK = 0.7;

/** One tap of the Feed tool drops this much food: about three taps fill a hungry pet. */
export const PORTION = 0.25;
/** A pet eats until its food need reaches this, so too much food means overfed. */
export const REFUSE_FOOD_ABOVE = 1.45;
/** How much of its food need a pet eats per second. */
const EAT_RATE = 0.12;
/**
 * How much the food need falls per meal a breed eats a day. A game day is short
 * (10 minutes), so meals are spread out: a dog eating twice a day needs feeding
 * about once a game day.
 */
const FOOD_PER_MEAL = 0.4;

export const PERSONALITIES: readonly Personality[] = ["playful", "shy", "lazy", "curious"];

/**
 * How each personality changes behavior, never needs: how often it moves and
 * how fast (`activity`, `pace`), how often it dashes about in play (`play`),
 * and where it likes to be (`explore`: above 0 it comes to the open front to
 * see what's going on, below 0 it keeps to the back, near its bed).
 */
export const PERSONALITY: Readonly<
  Record<Personality, { activity: number; pace: number; play: number; explore: number }>
> = {
  playful: { activity: 0.7, pace: 1.15, play: 0.12, explore: 0.1 },
  shy: { activity: 0.35, pace: 0.9, play: 0, explore: -0.5 },
  lazy: { activity: 0.2, pace: 0.8, play: 0, explore: 0 },
  curious: { activity: 0.6, pace: 1, play: 0.03, explore: 0.4 },
};

/** Options for a new pet. A pet from the shop is grown up; a baby is born at age 0. */
export type AnimalOptions = {
  sex?: Sex;
  /** Age in game days. Default: just grown up. */
  age?: number;
  /** Seconds until it first decides what to do (spreads pets' thinking out). */
  thinkOffset?: number;
};

/** A baby eats this much more often than an adult, at birth. */
const BABY_APPETITE = 0.5;
/** A baby takes this share of an adult's space at birth, growing to all of it. */
const BABY_SPACE = 0.4;

type Goal = "none" | "wander" | "run" | "eat" | "rest" | "use";

export type AnimalJSON = EntityJSON & {
  breed: string;
  /** The habitat it lives in. */
  habitat: string;
  personality: Personality;
  /** Only when male (female is the default). */
  sex?: Sex;
  /** Game days of medicine left. */
  medicine?: number;
  /** Game days before it can have young again. */
  breedRest?: number;
  /** Slots of its look the player changed (none: it looks as its breed does). */
  look?: PetLookJSON;
  /** Out with the player, and seconds until it's back. */
  away?: Away;
  awayLeft?: number;
  x: number;
  y: number;
  z: number;
  heading?: number;
};

/**
 * A pet. Every animal runs on this one class: its breed's data sets the numbers
 * (how often it eats, how much mess it makes, the space it needs) and its traits
 * add the rest (exercise, company, water). Decides what to do about once a
 * second, moves every step, and updates needs and health a few times a second.
 */
export class Animal extends Entity {
  readonly breed: Breed;
  readonly traits: readonly Trait[];
  readonly personality: Personality;
  readonly sex: Sex;
  habitat: Habitat | null = null;
  /** Game days of medicine left (it slows harm and speeds healing). */
  medicine = 0;
  /** Game days before it can have young again. */
  breedRest = 0;

  #look: PetLook;

  /** Position in its habitat (meters) now and at the step before, for smooth drawing. */
  readonly position: Vec3 = vec3();
  readonly previous: Vec3 = vec3();
  /** Facing, in radians around the vertical axis (0 faces +z). */
  heading = 0;
  previousHeading = 0;
  /** Meters per second it moved in the last step. */
  speed = 0;
  action: Action = "idle";
  /** Out of its habitat with the player, or null. */
  away: Away | null = null;
  /** True while the player plays as this pet (its own choices pause). */
  controlled = false;
  /** Where the player steers it: a direction in the habitat (x, z), length 0 to 1. */
  readonly steer = { x: 0, z: 0 };

  readonly food: Need;
  readonly rest: Need;

  #goal: Goal = "none";
  #target: Vec3 = vec3();
  #meal: Food | null = null;
  #think: number;
  #running = false;
  #signLevel = 0;
  #signNeed: NeedId | null = null;
  #signLow = true;
  #shownState: LifeState = "healthy";
  #awayLeft = 0;
  /** Needs items meet (fun, scratching, cover), most urgent first when choosing. */
  #itemNeeds: Need[] = [];
  #item: Item | null = null;
  #offer: Offer | null = null;
  #useTime = 0;
  /** Seconds before it can bat a ball or push a swing again. */
  #pushRest = 0;
  #specialWanted = false;
  #specialLeft = 0;
  #specialRest = 0;

  constructor(
    id: string,
    name: string,
    breed: Breed,
    personality: Personality,
    options: AnimalOptions = {},
  ) {
    super(id, name);
    this.breed = breed;
    this.#look = defaultPetLook(breed.id);
    this.personality = personality;
    this.sex = options.sex ?? "female";
    this.age = options.age ?? breed.growth.adultAge;
    this.#think = options.thinkOffset ?? 0;
    // Food: 0.3 to 1.2 is fine; below is hungry, above is overfed (both harm).
    this.food = this.addNeed(
      new Need(
        { id: "food", low: 0.3, high: 1.2, max: 1.6, noticeBelow: 0.42, noticeAbove: 1.05 },
        0.6,
      ),
    );
    this.rest = this.addNeed(new Need({ id: "rest", low: 0.15, noticeBelow: 0.3, weight: 0.4 }));
    this.traits = makeTraits(breed.traits);
    for (const trait of this.traits) trait.attach(this);
    for (const trait of this.traits) {
      const need = trait.itemNeed ? this.need(trait.itemNeed) : undefined;
      if (need) this.#itemNeeds.push(need);
    }
    // Animals not living in water need a clean home (water animals need clean water instead).
    if (!this.need("water")) {
      this.addNeed(new Need({ id: "clean", low: 0.5, noticeBelow: 0.7, weight: 0.8 }));
    }
    // Space: 1 is comfortable; at its minimum size it is as cramped as it gets.
    const floor = breed.space.min / breed.space.comfortable;
    this.addNeed(new Need({ id: "space", low: 1, floor: Math.min(floor, 0.99), weight: 0.4 }));
  }

  /** How grown up it is: 0 at birth to 1 grown up. */
  get growth(): number {
    return Math.min(1, Math.max(0, this.age / this.breed.growth.adultAge));
  }

  get isBaby(): boolean {
    return this.growth < 1;
  }

  /** Its size compared with an adult (babies are small). */
  get size(): number {
    const birth = this.breed.growth.birthSize;
    return birth + (1 - birth) * this.growth;
  }

  /** How much of an adult's space it takes. */
  get spaceScale(): number {
    return BABY_SPACE + (1 - BABY_SPACE) * this.growth;
  }

  /** Its coat, markings, eyes and what it wears. A new object each time it changes. */
  get look(): PetLook {
    return this.#look;
  }

  /** Sets its look, keeping only what its breed can have. */
  set look(look: PetLook) {
    this.#look = cleanPetLook(this.breed.id, look);
  }

  /** Gives it a dose of medicine (the player does; see MEDICINE). */
  giveMedicine(): void {
    this.medicine = MEDICINE.days;
  }

  protected override harmRate(): number {
    return this.medicine > 0 ? MEDICINE.harm : 1;
  }

  protected override healRate(): number {
    return this.medicine > 0 ? MEDICINE.heal : 1;
  }

  /** True while it's running for exercise. */
  get isRunning(): boolean {
    return this.#running;
  }

  get isSleeping(): boolean {
    return this.action === "sleep";
  }

  /**
   * How loudly it asks for attention: 0 nothing, 1 a first sign (getting
   * hungry), 2 a need is harming it (unhappy), 3 sick or dying.
   */
  get signLevel(): number {
    return this.#signLevel;
  }

  /** The need behind the current sign, if any. */
  get signNeed(): NeedId | null {
    return this.#signNeed;
  }

  /** Whether the sign's need is too low (hungry) rather than too high (overfed). */
  get signLow(): boolean {
    return this.#signLow;
  }

  /** Puts it somewhere in its habitat (when it arrives, or for a fixed start). */
  placeAt(x: number, y: number, z: number): void {
    setVec3(this.position, x, y, z);
    setVec3(this.previous, x, y, z);
    setVec3(this.#target, x, y, z);
  }

  protected override harmScale(need: Need): number {
    // Breeds that gain weight easily suffer more from overfeeding.
    if (need.id === "food" && need.value > need.high) return this.breed.food.weightGain ?? 1;
    return 1;
  }

  /** Moves and decides. Runs every simulation step. */
  step(dt: number, ctx: StepContext): void {
    this.previous.x = this.position.x;
    this.previous.y = this.position.y;
    this.previous.z = this.position.z;
    this.previousHeading = this.heading;
    this.speed = 0;
    const habitat = this.habitat;
    if (!habitat) return;

    if (!this.alive) {
      this.#rest(habitat, dt);
      return;
    }
    if (this.#pushRest > 0) this.#pushRest -= dt;
    if (this.away) {
      this.action = "idle";
      this.#awayLeft -= dt;
      if (this.#awayLeft <= 0) this.#comeBack(habitat, ctx);
      return;
    }
    if (this.controlled) {
      this.#steerStep(habitat, dt, ctx);
      return;
    }

    this.#think -= dt;
    if (this.#think <= 0) {
      this.#decide(habitat, ctx);
      this.#think = ctx.random.range(0.8, 1.6);
    }

    if (this.#goal === "eat") {
      const meal = this.#meal;
      if (!meal || !meal.active || this.food.value >= REFUSE_FOOD_ABOVE) {
        this.#stop();
        this.#think = 0;
        return;
      }
      setVec3(this.#target, meal.x, meal.y, meal.z);
      if (this.breed.moves === "walks") this.#target.y = habitat.floorY;
    }
    if (this.#goal === "use") {
      const item = this.#item;
      if (!item || !habitat.layout.items.includes(item)) {
        this.#stop();
        this.#think = 0;
        return;
      }
      habitat.useSpot(this, item, this.#target);
      // Chasing a ball is a run, for a dog.
      this.#running = this.breed.kind === "dog" && item.body?.spec.type === "ball";
    }

    if (this.#moveToward(this.#target, dt, this.#reach())) {
      if (this.#goal === "eat" && this.#meal) {
        this.#eat(this.#meal, dt, ctx);
      } else if (this.#goal === "use") {
        this.#use(dt);
      } else if (this.#goal === "rest") {
        this.action = "sleep";
      } else {
        this.action = "idle";
        this.#running = false;
      }
    } else {
      this.action = "move";
    }
  }

  /** How close it must get to its target. */
  #reach(): number {
    if (this.#goal === "eat") return this.breed.length * 0.55;
    if (this.#goal === "use") {
      const body = this.#item?.body;
      if (body?.spec.type === "ball") return body.radius + this.breed.length * this.size * 0.45;
      return this.breed.length * 0.15;
    }
    return 0.02;
  }

  #eat(meal: Food, dt: number, ctx: StepContext): void {
    this.action = "eat";
    const bite = Math.min(meal.amount, EAT_RATE * dt);
    meal.amount -= bite;
    // Eating while not yet full is feeding the right amount: that earns XP.
    if (this.food.value < 1) ctx.xp += (bite / PORTION) * XP.perPortionEaten;
    this.food.add(bite);
    if (meal.amount <= 1e-6) meal.clear();
  }

  /** Uses the item it went to: bats a ball and chases it, rocks a swing, scratches a post. */
  #use(dt: number): void {
    const item = this.#item;
    const offer = this.#offer;
    const need = offer ? this.need(offer.need) : undefined;
    if (!item || !offer || !need) {
      this.#stop();
      return;
    }
    this.action = USE_LOOKS[offer.action];
    this.#useTime += dt;
    this.#useItem(item, offer, need, dt);
    if (need.value >= 0.98 || this.#useTime > USE_SECONDS) {
      this.#stop();
      this.#think = 0;
    }
  }

  /** What using an item does: physics toys move, and the need fills. */
  #useItem(item: Item, offer: Offer, need: Need, dt: number): void {
    const body = item.body;
    if (body?.spec.type === "ball") {
      if (this.#pushRest <= 0) {
        // Bat it away from itself, then chase it (dogs run: that's exercise too).
        let dx = body.x - this.position.x;
        let dz = body.z - this.position.z;
        const dist = Math.hypot(dx, dz);
        dx = dist > 1e-6 ? dx / dist : Math.sin(this.heading);
        dz = dist > 1e-6 ? dz / dist : Math.cos(this.heading);
        const kick = this.breed.speed.run * KICK;
        body.push(dx * kick, kick * 0.3, dz * kick);
        this.#pushRest = 0.9;
        need.add(offer.rate * 1.5);
      }
      this.action = "move";
      return;
    }
    if (body && this.#pushRest <= 0) {
      body.push(this.#useTime % 2 < 1 ? 1.2 : -1.2, 0, 0);
      this.#pushRest = 1.4;
    }
    need.add(offer.rate * dt);
  }

  /** Updates needs, traits, age and health. A few times a second. */
  updateNeeds(dt: number, ctx: StepContext): void {
    if (!this.alive) return;
    const habitat = this.habitat;
    const asleep = this.isSleeping;
    const wasBaby = this.isBaby;
    this.age += dt / ctx.cycle;
    if (wasBaby && !this.isBaby) {
      ctx.xp += XP.babyGrownUp;
      ctx.events.push({
        type: "grownUp",
        habitatId: habitat?.id ?? "",
        animalId: this.id,
        name: this.name,
      });
    }
    if (this.medicine > 0) this.medicine = Math.max(0, this.medicine - dt / ctx.cycle);
    if (this.breedRest > 0) this.breedRest = Math.max(0, this.breedRest - dt / ctx.cycle);
    // Babies grow fast and eat more often.
    const appetite = 1 + BABY_APPETITE * (1 - this.growth);
    this.food.add(
      (-FOOD_PER_MEAL * this.breed.food.mealsPerDay * appetite * dt * (asleep ? 0.5 : 1)) /
        ctx.cycle,
    );
    // Awake, rest runs down over most of a day; a good sleep restores it in two minutes.
    this.rest.add(asleep ? dt / 120 : -dt / (0.75 * ctx.cycle));
    if (habitat) {
      this.need("clean")?.set(habitat.cleanliness);
      this.need("space")?.set(habitat.spaceRatio);
    }
    for (const trait of this.traits) trait.update(this, dt, ctx);
    this.updateHealth(dt);
    if (this.state === "healthy") ctx.xp += (XP.perHealthyPetMinute * dt) / 60;
    this.#updateSigns(ctx);
  }

  /** Works out its signs without making news (after loading a save: nothing new happened). */
  settleSigns(): void {
    const quiet: StepContext["events"] = [];
    this.#updateSigns({ events: quiet } as Pick<StepContext, "events">);
    this.#shownState = this.state;
  }

  #updateSigns(ctx: Pick<StepContext, "events">): void {
    const habitatId = this.habitat?.id ?? "";
    let level = 0;
    let signNeed: Need | null = null;
    for (const need of this.needs) {
      const needLevel =
        need.severity > 0.5 ? 3 : need.severity > 0 ? 2 : need.isLow || need.isHigh ? 1 : 0;
      if (needLevel > level) {
        level = needLevel;
        signNeed = need;
      }
    }
    const state = this.state;
    if (state === "sick" || state === "dying" || state === "dead") level = 3;
    // A new or growing sign is news (a calm message in the UI); a fading one isn't.
    if (signNeed && level > this.#signLevel && signNeed.id !== "space") {
      ctx.events.push({
        type: "sign",
        habitatId,
        animalId: this.id,
        name: this.name,
        need: signNeed.id,
        low: signNeed.isLow || !signNeed.isHigh,
        level,
      });
    }
    this.#signLevel = level;
    this.#signNeed = signNeed?.id ?? null;
    this.#signLow = signNeed ? signNeed.isLow || !signNeed.isHigh : true;
    if (state !== this.#shownState) {
      this.#shownState = state;
      ctx.events.push({ type: "state", habitatId, animalId: this.id, name: this.name, state });
    }
  }

  #decide(habitat: Habitat, ctx: StepContext): void {
    const random = ctx.random;
    const state = this.state;
    const tired = this.rest.value < 0.3;
    const sleepy = ctx.night || tired;
    const willingToEat = this.food.value < REFUSE_FOOD_ABOVE;
    const hungry = this.food.value < 0.6;
    const meal = willingToEat ? habitat.nearestFood(this.position) : null;
    this.#running = false;

    // At night it wakes only for food when hungry; by day any food tempts it.
    if (meal && (!sleepy || hungry)) {
      this.#goal = "eat";
      this.#meal = meal;
      return;
    }
    this.#meal = null;
    if (sleepy) {
      if (this.#goal !== "rest") {
        this.#goal = "rest";
        habitat.restSpot(this, this.#target);
        // Pets sharing a bed lie side by side.
        const index = habitat.animals.indexOf(this);
        this.#target.x += (index - (habitat.animals.length - 1) / 2) * this.breed.length * 0.9;
        habitat.keepInside(this, this.#target);
      }
      return;
    }
    if (this.#goal === "rest") this.#goal = "none";

    const unwell = state === "sick" || state === "dying";
    if (unwell) {
      // Sick pets keep still, and lie down a lot.
      this.#goal = random.chance(0.1) ? "wander" : "none";
      if (this.#goal === "none") this.#stop();
      else habitat.randomSpot(this, random, this.#target);
      return;
    }
    // Busy with a toy: carry on until done.
    if (this.#goal === "use" && this.#item) return;
    const personality = PERSONALITY[this.personality];
    if (this.#pickItem(habitat, personality.play > 0.1 ? WANT_ITEM + 0.15 : WANT_ITEM)) return;
    for (const trait of this.traits) {
      if (trait.wantsToRun(this) && random.chance(0.6)) {
        this.#goal = "run";
        this.#running = true;
        habitat.randomSpot(this, random, this.#target);
        return;
      }
    }
    // Playful pets dash about now and then, just for fun.
    if (this.#goal !== "run" && random.chance(personality.play)) {
      this.#goal = "run";
      this.#running = true;
      habitat.randomSpot(this, random, this.#target);
      return;
    }
    const busy =
      this.breed.moves === "swims" ? Math.max(personality.activity, 0.6) : personality.activity;
    if (this.#goal === "none" || this.action === "idle") {
      if (random.chance(busy)) {
        this.#goal = "wander";
        habitat.randomSpot(this, random, this.#target);
        this.#leanTarget(habitat, personality.explore);
      } else {
        this.#stop();
      }
    }
  }

  /**
   * Picks the item that best meets its most urgent need an item can meet (a
   * toy when bored, a post to scratch, a plant to hide in): the nearest that
   * offers it. True if it found one and is on its way.
   */
  #pickItem(habitat: Habitat, want: number): boolean {
    const kind = this.breed.kind;
    let best: Item | null = null;
    let bestOffer: Offer | null = null;
    let bestValue = want;
    for (const need of this.#itemNeeds) {
      if (need.value >= bestValue) continue;
      let nearest: Item | null = null;
      let nearestOffer: Offer | null = null;
      let nearestDistance = Infinity;
      for (const item of habitat.layout.items) {
        const offer = item.offer(need.id, kind);
        if (!offer) continue;
        const d = (item.x - this.position.x) ** 2 + (item.z - this.position.z) ** 2;
        if (d < nearestDistance) {
          nearestDistance = d;
          nearest = item;
          nearestOffer = offer;
        }
      }
      if (nearest) {
        best = nearest;
        bestOffer = nearestOffer;
        bestValue = need.value;
      }
    }
    if (!best || !bestOffer) return false;
    this.#goal = "use";
    this.#item = best;
    this.#offer = bestOffer;
    this.#useTime = 0;
    habitat.useSpot(this, best, this.#target);
    return true;
  }

  /** Curious pets drift toward the open front; shy ones toward the back, near their bed. */
  #leanTarget(habitat: Habitat, explore: number): void {
    if (explore === 0) return;
    const t = this.#target;
    if (explore > 0) {
      t.z += (habitat.spec.depth / 2 - t.z) * explore;
    } else {
      const rest = habitat.spec.rest;
      t.x += (rest.x - t.x) * -explore;
      t.z += (rest.z - t.z) * -explore;
    }
    habitat.keepInside(this, t);
  }

  #stop(): void {
    this.#goal = "none";
    this.#meal = null;
    this.#item = null;
    this.#offer = null;
    this.#running = false;
    setVec3(this.#target, this.position.x, this.position.y, this.position.z);
    this.action = "idle";
  }

  /** Moves toward a point; true once within `reach` of it. */
  #moveToward(target: Vec3, dt: number, reach: number): boolean {
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const dz = target.z - this.position.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance <= reach) return true;

    const { pace } = PERSONALITY[this.personality];
    const state = this.state;
    const health = state === "dying" ? 0.35 : state === "sick" ? 0.55 : 1;
    const fast =
      this.#goal === "run" ||
      (this.#goal === "eat" && this.food.value < 0.6) ||
      (this.#goal === "use" && this.#item?.body?.spec.type === "ball");
    // Little ones have little legs.
    const top =
      (fast ? this.breed.speed.run : this.breed.speed.walk) *
      pace *
      health *
      (0.5 + 0.5 * this.size);
    const move = Math.min(distance - reach * 0.5, top * dt);
    this.position.x += (dx / distance) * move;
    this.position.y += (dy / distance) * move;
    this.position.z += (dz / distance) * move;
    this.speed = move / dt;
    // Turn toward where it's going (a little at a time, so it looks natural).
    if (Math.abs(dx) + Math.abs(dz) > 1e-6) {
      const want = Math.atan2(dx, dz);
      let turn = want - this.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.heading += turn * Math.min(1, dt * 8);
    }
    return false;
  }

  // ---------- Out with the player ----------

  /** Goes out with the player for `seconds` (a walk, time out of the cage). */
  goAway(away: Away, seconds: number): void {
    this.#stop();
    this.controlled = false;
    this.away = away;
    this.#awayLeft = seconds;
    this.speed = 0;
  }

  /** Seconds until it's back. */
  get awayLeft(): number {
    return this.away ? this.#awayLeft : 0;
  }

  #comeBack(habitat: Habitat, ctx: StepContext): void {
    const was = this.away;
    this.away = null;
    this.#awayLeft = 0;
    // Back in at the open front.
    setVec3(this.position, 0, this.position.y, habitat.spec.depth * 0.3);
    habitat.keepInside(this, this.position);
    this.placeAt(this.position.x, this.position.y, this.position.z);
    this.#think = 0;
    if (was) {
      ctx.events.push({
        type: "back",
        habitatId: habitat.id,
        animalId: this.id,
        name: this.name,
        away: was,
      });
    }
  }

  // ---------- Played by the player ----------

  /** Why it can't do its special move now (hungry, tired or sick pets are slow), or null. */
  get controlLimit(): ControlLimit | null {
    const state = this.state;
    if (state === "sick" || state === "dying") return "sick";
    if (this.rest.value < 0.3) return "tired";
    if (this.food.value < this.food.low) return "hungry";
    return null;
  }

  /** The player takes control (true) or hands it back to its own choices (false). */
  setControlled(on: boolean): void {
    this.controlled = on;
    this.steer.x = this.steer.z = 0;
    this.#specialWanted = false;
    this.#specialLeft = 0;
    this.#stop();
    this.#think = 0;
  }

  /** Asks for the special move on the next step (ignored if it can't now). */
  special(): void {
    this.#specialWanted = true;
  }

  /** Seconds left of the special move it's doing, if any. */
  get specialLeft(): number {
    return this.#specialLeft;
  }

  /** Moves as the player steers: the same rules as its own choices, only the player decides. */
  #steerStep(habitat: Habitat, dt: number, ctx: StepContext): void {
    const move = SPECIAL_MOVES[this.breed.kind];
    const limit = this.controlLimit;
    if (this.#specialRest > 0) this.#specialRest -= dt;
    if (this.#specialWanted) {
      this.#specialWanted = false;
      if (!limit && this.#specialRest <= 0) {
        this.#specialLeft = move.seconds;
        this.#specialRest = move.seconds + move.rest;
      }
    }
    const special = this.#specialLeft > 0;
    if (special) this.#specialLeft = Math.max(0, this.#specialLeft - dt);

    let sx = this.steer.x;
    let sz = this.steer.z;
    const length = Math.hypot(sx, sz);
    const amount = Math.min(1, length);
    if (length > 1) {
      sx /= length;
      sz /= length;
    }
    const state = this.state;
    const health = state === "dying" ? 0.35 : state === "sick" ? 0.55 : 1;
    const weak = limit ? 0.6 : 1;
    const little = 0.5 + 0.5 * this.size;
    const dashing = special && move.lift === undefined;
    const top =
      (dashing
        ? this.breed.speed.run * move.speed
        : this.breed.speed.walk + (this.breed.speed.run - this.breed.speed.walk) * 0.25) *
      health *
      weak *
      little;
    // A dash goes straight ahead even without steering.
    if (dashing && amount < 0.2) {
      sx = Math.sin(this.heading);
      sz = Math.cos(this.heading);
    }
    const p = this.position;
    const x0 = p.x;
    const y0 = p.y;
    const z0 = p.z;
    p.x += sx * top * dt;
    p.z += sz * top * dt;
    this.#steerHeight(habitat, move, special, dt);
    habitat.keepOutOfFurniture(this, p);
    habitat.keepInside(this, p);
    const moved = Math.hypot(p.x - x0, p.y - y0, p.z - z0);
    this.speed = moved / dt;
    this.#running = dashing || (amount > 0.85 && this.breed.kind === "dog");
    if (Math.abs(sx) + Math.abs(sz) > 1e-3) {
      let turn = Math.atan2(sx, sz) - this.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.heading += turn * Math.min(1, dt * 10);
    }
    if (moved > 1e-4) {
      this.action = "move";
      return;
    }
    // Standing still: it eats food in reach and uses things it's next to, as it would on its own.
    const meal = this.food.value < REFUSE_FOOD_ABOVE ? habitat.nearestFood(p) : null;
    if (meal && Math.hypot(meal.x - p.x, meal.z - p.z) < this.breed.length * 0.7) {
      this.#eat(meal, dt, ctx);
      return;
    }
    this.action = "idle";
    for (const need of this.#itemNeeds) {
      for (const item of habitat.layout.items) {
        const offer = item.offer(need.id, this.breed.kind);
        if (!offer) continue;
        const spot = habitat.useSpot(this, item, this.#target);
        const reach = Math.max(item.data.size.w, item.data.size.d) / 2 + this.breed.length * 0.6;
        if (Math.hypot(spot.x - p.x, spot.z - p.z) > reach) continue;
        this.action = USE_LOOKS[offer.action];
        this.#useItem(item, offer, need, dt);
        return;
      }
    }
  }

  /** Up and down while played: a cat's pounce hops, a bird flaps up and glides down to a perch. */
  #steerHeight(
    habitat: Habitat,
    move: (typeof SPECIAL_MOVES)[keyof typeof SPECIAL_MOVES],
    special: boolean,
    dt: number,
  ): void {
    const p = this.position;
    const length = this.breed.length;
    if (this.breed.moves === "walks") {
      const hop = move.hop ?? 0;
      const t = special ? 1 - this.#specialLeft / move.seconds : 0;
      p.y = habitat.floorY + (special ? Math.sin(Math.PI * t) * hop * length : 0);
    } else if (this.breed.moves === "flies") {
      if (special) {
        p.y += (move.lift ?? 0) * length * dt;
        return;
      }
      // Gliding down: lands on a perch underneath, or the floor.
      const fall = length * 1.5 * dt;
      let land = habitat.floorY;
      for (const perch of habitat.perches) {
        if (perch.y > p.y + 1e-6 || perch.y <= land) continue;
        if (Math.abs(p.x - perch.x) <= perch.length / 2 && Math.abs(p.z - perch.z) < length * 0.4)
          land = perch.y;
      }
      p.y = Math.max(land, p.y - fall);
    }
  }

  /** A pet that has died rests calmly where it lay (fish settle on the bottom). */
  #rest(habitat: Habitat, dt: number): void {
    this.action = "sleep";
    if (this.breed.moves !== "walks" && this.position.y > habitat.floorY) {
      this.position.y = Math.max(habitat.floorY, this.position.y - 0.05 * dt);
    }
  }

  /** Random personality, picked with the seeded random. */
  static randomPersonality(random: Random): Personality {
    return random.pick(PERSONALITIES);
  }

  override toJSON(): AnimalJSON {
    const json: AnimalJSON = {
      ...super.toJSON(),
      breed: this.breed.id,
      habitat: this.habitat?.id ?? "",
      personality: this.personality,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
    };
    if (this.sex !== "female") json.sex = this.sex;
    if (this.heading !== 0) json.heading = this.heading;
    if (this.medicine > 0) json.medicine = this.medicine;
    if (this.breedRest > 0) json.breedRest = this.breedRest;
    const look = petLookToJSON(this.breed.id, this.#look);
    if (look) json.look = look;
    if (this.away) {
      json.away = this.away;
      json.awayLeft = this.#awayLeft;
    }
    return json;
  }

  /** Remakes a saved pet (not yet in a habitat). `breed` comes from content, never the save. */
  static fromJSON(json: AnimalJSON, breed: Breed, thinkOffset = 0): Animal {
    // Pets also arrive from other players (trades): anything the game can't use is refused.
    if (!PERSONALITIES.includes(json.personality)) {
      throw new Error(`save: pet ${json.id} has no personality ${String(json.personality)}`);
    }
    if (json.away !== undefined && json.away !== "walk" && json.away !== "outing") {
      throw new Error(`save: pet ${json.id} is away at ${String(json.away)}`);
    }
    const animal = new Animal(json.id, json.name, breed, json.personality, {
      sex: json.sex === "male" ? "male" : "female",
      thinkOffset,
    });
    animal.restore(json);
    animal.placeAt(finite(json.x), finite(json.y), finite(json.z));
    animal.heading = finite(json.heading);
    animal.previousHeading = animal.heading;
    animal.medicine = Math.max(0, finite(json.medicine));
    animal.breedRest = Math.max(0, finite(json.breedRest));
    if (json.look) animal.#look = petLookFromJSON(breed.id, json.look);
    if (json.away) animal.goAway(json.away, finite(json.awayLeft));
    return animal;
  }
}

/** A saved number, or 0 when it's missing or isn't a usable number. */
function finite(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

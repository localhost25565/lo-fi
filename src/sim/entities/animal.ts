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

/** What an animal is doing, for the renderer to show. */
export type Action = "idle" | "move" | "eat" | "sleep";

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

type Goal = "none" | "wander" | "run" | "eat" | "rest";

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

  /** Position in its habitat (meters) now and at the step before, for smooth drawing. */
  readonly position: Vec3 = vec3();
  readonly previous: Vec3 = vec3();
  /** Facing, in radians around the vertical axis (0 faces +z). */
  heading = 0;
  previousHeading = 0;
  /** Meters per second it moved in the last step. */
  speed = 0;
  action: Action = "idle";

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

  constructor(
    id: string,
    name: string,
    breed: Breed,
    personality: Personality,
    options: AnimalOptions = {},
  ) {
    super(id, name);
    this.breed = breed;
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

    const reach = this.#goal === "eat" ? this.breed.length * 0.55 : 0.02;
    if (this.#moveToward(this.#target, dt, reach)) {
      if (this.#goal === "eat" && this.#meal) {
        this.action = "eat";
        const bite = Math.min(this.#meal.amount, EAT_RATE * dt);
        this.#meal.amount -= bite;
        // Eating while not yet full is feeding the right amount: that earns XP.
        if (this.food.value < 1) ctx.xp += (bite / PORTION) * XP.perPortionEaten;
        this.food.add(bite);
        if (this.#meal.amount <= 1e-6) this.#meal.clear();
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
    const personality = PERSONALITY[this.personality];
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
    const fast = this.#goal === "run" || (this.#goal === "eat" && this.food.value < 0.6);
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
    return json;
  }

  /** Remakes a saved pet (not yet in a habitat). `breed` comes from content, never the save. */
  static fromJSON(json: AnimalJSON, breed: Breed, thinkOffset = 0): Animal {
    const animal = new Animal(json.id, json.name, breed, json.personality, {
      sex: json.sex ?? "female",
      thinkOffset,
    });
    animal.restore(json);
    animal.placeAt(json.x, json.y, json.z);
    animal.heading = json.heading ?? 0;
    animal.previousHeading = animal.heading;
    animal.medicine = json.medicine ?? 0;
    animal.breedRest = json.breedRest ?? 0;
    return animal;
  }
}

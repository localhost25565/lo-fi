import type { Animal } from "./entities/animal.ts";
import { feed as feedFood, clean as cleanHabitat } from "./care.ts";
import { DayNight, type DayNightOptions } from "./clock.ts";
import type { Habitat } from "./habitats/habitat.ts";
import { Random } from "./random.ts";
import type { StepContext, WorldEvent } from "./step.ts";

/** Needs and health update this often (seconds): a few times a second, not every step. */
export const NEEDS_INTERVAL = 0.25;

/**
 * The whole game: every habitat and pet, game time and the seeded random.
 * `step(dt)` updates everything; player actions (feed, clean) go through here.
 * Imports nothing from the renderer, the UI or the browser.
 */
export class World {
  readonly random: Random;
  readonly dayNight: DayNight;
  readonly habitats: Habitat[] = [];
  /** News for the UI since it last read them (it empties the list). */
  readonly events: WorldEvent[] = [];
  /** Game time in seconds. */
  time = 0;
  #needsTimer = 0;
  #nextId = 1;
  #ctx: StepContext;

  constructor(seed: number, dayNight: DayNightOptions = {}) {
    this.random = new Random(seed);
    this.dayNight = new DayNight(dayNight);
    this.#ctx = {
      time: 0,
      cycle: this.dayNight.cycle,
      night: false,
      daylight: 1,
      random: this.random,
      events: this.events,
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
    for (const habitat of this.habitats) habitat.step(dt, this.#ctx);
    this.#needsTimer += dt;
    while (this.#needsTimer >= NEEDS_INTERVAL) {
      this.#needsTimer -= NEEDS_INTERVAL;
      for (const habitat of this.habitats) habitat.updateNeeds(NEEDS_INTERVAL, this.#ctx);
    }
  }

  /** Feed: one portion at (x, z) in a habitat. */
  feed(habitatId: string, x: number, z: number): boolean {
    const habitat = this.habitat(habitatId);
    return habitat ? feedFood(habitat, x, z) : false;
  }

  /** Clean: scrubbing `distance` meters in a habitat. */
  clean(habitatId: string, distance: number): void {
    const habitat = this.habitat(habitatId);
    if (habitat) cleanHabitat(habitat, distance);
  }

  /** Makes a pet of a breed and puts it in a habitat at a random spot. */
  adopt(habitat: Habitat, animal: Animal): Animal {
    habitat.add(animal);
    const spot = { x: 0, y: 0, z: 0 };
    habitat.randomSpot(animal, this.random, spot);
    animal.placeAt(spot.x, spot.y, spot.z);
    animal.heading = this.random.range(-Math.PI, Math.PI);
    animal.previousHeading = animal.heading;
    return animal;
  }

  #updateContext(): void {
    const ctx = this.#ctx;
    ctx.time = this.time;
    ctx.night = this.dayNight.isNight(this.time);
    ctx.daylight = this.dayNight.daylight(this.time);
  }
}

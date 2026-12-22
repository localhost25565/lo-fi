import { BREEDS } from "../../src/content/animals/index.ts";
import {
  aviary,
  backyard,
  bettaBowl,
  goldfishTank,
  livingRoom,
} from "../../src/content/habitats/presets.ts";
import { habitatSize } from "../../src/content/habitats/sizes.ts";
import { tankSize } from "../../src/content/habitats/tanks.ts";
import { FOODS } from "../../src/content/shop/catalog.ts";
import { Animal } from "../../src/sim/entities/animal.ts";
import type { Breed } from "../../src/sim/entities/breed.ts";
import { Cage } from "../../src/sim/habitats/cage.ts";
import type { Habitat } from "../../src/sim/habitats/habitat.ts";
import { House } from "../../src/sim/habitats/house.ts";
import { Tank, type TankGear } from "../../src/sim/habitats/tank.ts";
import { Yard } from "../../src/sim/habitats/yard.ts";
import { World } from "../../src/sim/world.ts";

/** Simulation step for tests: a power of two, so time adds up exactly. */
export const DT = 1 / 16;
export const SEED = 1234;

export function breed(id: string): Breed {
  const found = BREEDS[id];
  if (!found) throw new Error(`no breed ${id}`);
  return found;
}

/** A suitable home for each breed, as in the sandbox. */
export function homeFor(world: World, breedId: string, gear?: Partial<TankGear>): Habitat {
  const id = world.newId("h");
  switch (breed(breedId).kind) {
    case "dog":
      return new Yard(id, backyard, habitatSize("yard90"));
    case "cat":
      return new House(id, livingRoom, habitatSize("room30"));
    case "bird":
      return new Cage(id, aviary, habitatSize("cage1"));
    case "fish":
      return breedId === "betta"
        ? new Tank(id, bettaBowl, tankSize("bowl5"), { heater: true, filter: true, ...gear })
        : new Tank(id, goldfishTank, tankSize("tank125"), { heater: false, filter: true, ...gear });
  }
}

/** Gives a world plenty of every food, so tests about care never run out. */
export function stock(world: World): World {
  for (const food of Object.values(FOODS)) world.inventory.add(food.id, 10000);
  return world;
}

/** A world with one pet (or more of the same home) in a suitable habitat. */
export function petWorld(
  breedIds: string[],
  gear?: Partial<TankGear>,
): { world: World; habitat: Habitat; pets: Animal[] } {
  const world = stock(new World(SEED));
  const habitat = world.addHabitat(homeFor(world, breedIds[0] ?? "", gear));
  const pets = breedIds.map((id, i) =>
    world.adopt(habitat, new Animal(world.newId("p"), `Pet ${i}`, breed(id), "curious")),
  );
  return { world, habitat, pets };
}

/** Steps the world for `seconds` of game time, calling `each` every whole second. */
export function run(world: World, seconds: number, each?: (second: number) => void): void {
  const steps = Math.round(1 / DT);
  for (let s = 0; s < seconds; s++) {
    for (let i = 0; i < steps; i++) world.step(DT);
    each?.(s + 1);
  }
}

/** Steps whole seconds until `done()` is true; returns the seconds run (or -1 if never). */
export function runUntil(
  world: World,
  maxSeconds: number,
  done: () => boolean,
  each?: () => void,
): number {
  const steps = Math.round(1 / DT);
  for (let s = 1; s <= maxSeconds; s++) {
    for (let i = 0; i < steps; i++) world.step(DT);
    each?.();
    if (done()) return s;
  }
  return -1;
}

/** Every breed id. */
export const ALL_BREEDS = Object.keys(BREEDS);

/**
 * A good carer for one pet: the right amount of food when hungry, a clean
 * home and water, brushing, walks and time out when they're wanted.
 */
export function goodCare(world: World, habitat: Habitat, pet: Animal): void {
  if (pet.alive && !pet.away && pet.food.value < 0.5 && habitat.foodLeft === 0) {
    world.feed(habitat.id, pet.position.x, pet.position.z);
    world.feed(habitat.id, pet.position.x, pet.position.z);
  }
  homeCare(world, habitat);
  if ((pet.need("grooming")?.value ?? 1) < 0.5) world.brush(pet.id, 1);
  if ((pet.need("eyes")?.value ?? 1) < 0.5) world.wipeEyes(pet.id);
  const out = pet.need("exercise") ?? pet.need("outing");
  if (out && out.value < 0.4 && (pet.need("outing") || habitat.kind === "yard"))
    world.takeOut(pet.id);
}

/** Cleans a home that's getting dirty, and changes a tank's water when it needs it. */
export function homeCare(world: World, habitat: Habitat): void {
  if (habitat.dirt > 0.2) world.clean(habitat.id, 100);
  if (habitat instanceof Tank && habitat.waterQuality < 0.8) world.changeWater(habitat.id);
}

/** A good carer for every pet in every habitat. */
export function careForAll(world: World): void {
  for (const habitat of world.habitats) {
    for (const pet of habitat.animals) goodCare(world, habitat, pet);
    homeCare(world, habitat);
  }
}

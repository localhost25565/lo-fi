import { BREEDS } from "../content/animals/index.ts";
import {
  aviary,
  backyard,
  bettaBowl,
  goldfishTank,
  livingRoom,
} from "../content/habitats/presets.ts";
import { tankSize } from "../content/habitats/tanks.ts";
import { Animal } from "./entities/animal.ts";
import { Cage } from "./habitats/cage.ts";
import type { Habitat } from "./habitats/habitat.ts";
import { House } from "./habitats/house.ts";
import { Tank } from "./habitats/tank.ts";
import { Yard } from "./habitats/yard.ts";
import { World } from "./world.ts";

/** The prototype's fixed starting seed. */
export const SANDBOX_SEED = 20261221;

/**
 * The prototype's fixed starting world (saving and first launch come later):
 * all eight starting animals, each in a habitat that suits it.
 */
export function createSandbox(seed = SANDBOX_SEED): World {
  const world = new World(seed);
  const homes: [Habitat, [breed: string, name: string][]][] = [
    [
      new Yard(world.newId("h"), backyard),
      [
        ["goldenRetriever", "Biscuit"],
        ["husky", "Koda"],
      ],
    ],
    [
      new House(world.newId("h"), livingRoom),
      [
        ["persian", "Mochi"],
        ["britishShorthair", "Earl"],
      ],
    ],
    [
      new Cage(world.newId("h"), aviary),
      [
        ["budgie", "Kiwi"],
        ["cockatiel", "Pip"],
      ],
    ],
    [
      new Tank(world.newId("h"), bettaBowl, tankSize("bowl5"), { heater: true, filter: true }),
      [["betta", "Ember"]],
    ],
    [
      new Tank(world.newId("h"), goldfishTank, tankSize("tank125"), {
        heater: false,
        filter: true,
      }),
      [["goldfish", "Nugget"]],
    ],
  ];
  let index = 0;
  for (const [habitat, pets] of homes) {
    world.addHabitat(habitat);
    for (const [breedId, name] of pets) {
      const breed = BREEDS[breedId];
      if (!breed) throw new Error(`No breed ${breedId}`);
      const personality = Animal.randomPersonality(world.random);
      // Spread their thinking over the first second (time slicing).
      const animal = new Animal(world.newId("p"), name, breed, personality, (index++ * 0.13) % 1);
      world.adopt(habitat, animal);
    }
  }
  return world;
}

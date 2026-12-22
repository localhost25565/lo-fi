import { BREEDS } from "../content/animals/index.ts";
import { STARTING_COINS, STARTING_FOOD } from "../content/economy.ts";
import {
  aviary,
  backyard,
  bettaBowl,
  goldfishTank,
  livingRoom,
} from "../content/habitats/presets.ts";
import { habitatSize } from "../content/habitats/sizes.ts";
import { tankSize } from "../content/habitats/tanks.ts";
import { FOODS } from "../content/shop/catalog.ts";
import { Animal } from "./entities/animal.ts";
import type { Kind } from "./entities/breed.ts";
import { Cage } from "./habitats/cage.ts";
import type { Habitat } from "./habitats/habitat.ts";
import { House } from "./habitats/house.ts";
import { Tank } from "./habitats/tank.ts";
import { Yard } from "./habitats/yard.ts";
import { freeCells } from "./home/home.ts";
import { World } from "./world.ts";

/** The sandbox's fixed seed. */
export const SANDBOX_SEED = 20261221;

/**
 * A test world (tests, and the debug panel in dev builds; a real new game starts
 * at first launch, see newGame.ts): all eight starting animals, each grown up
 * and in a habitat that suits it, laid out on the home map, with starting
 * coins and some of each food.
 */
export function createSandbox(seed = SANDBOX_SEED): World {
  const world = new World(seed);
  world.wallet.earn(STARTING_COINS);
  for (const kind of Object.keys(FOODS) as Kind[]) {
    world.inventory.add(FOODS[kind].id, STARTING_FOOD);
  }
  const homes: [Habitat, [breed: string, name: string][]][] = [
    [
      new House(world.newId("h"), livingRoom, habitatSize("room30")),
      [
        ["persian", "Mochi"],
        ["britishShorthair", "Earl"],
      ],
    ],
    [
      new Yard(world.newId("h"), backyard, habitatSize("yard90")),
      [
        ["goldenRetriever", "Biscuit"],
        ["husky", "Koda"],
      ],
    ],
    [
      new Cage(world.newId("h"), aviary, habitatSize("cage1")),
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
    const cell = freeCells(world.usedCells)[0];
    if (cell) habitat.cell = cell;
    world.addHabitat(habitat);
    for (const [breedId, name] of pets) {
      const breed = BREEDS[breedId];
      if (!breed) throw new Error(`No breed ${breedId}`);
      const personality = Animal.randomPersonality(world.random);
      const sex = world.random.chance(0.5) ? "female" : "male";
      // Spread their thinking over the first second (time slicing).
      const animal = new Animal(world.newId("p"), name, breed, personality, {
        sex,
        thinkOffset: (index++ * 0.13) % 1,
      });
      world.adopt(habitat, animal);
    }
  }
  return world;
}

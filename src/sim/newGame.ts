import { BREEDS } from "../content/animals/index.ts";
import { STARTING_COINS, STARTING_FOOD } from "../content/economy.ts";
import { preset } from "../content/habitats/presets.ts";
import { habitatSize } from "../content/habitats/sizes.ts";
import { FOODS } from "../content/shop/catalog.ts";
import { STARTERS, STARTER_NAMES } from "../content/starters.ts";
import { Animal } from "./entities/animal.ts";
import type { Kind } from "./entities/breed.ts";
import { createHabitat } from "./habitats/factory.ts";
import type { CharacterLook } from "./player.ts";
import { World } from "./world.ts";

export type NewGame = {
  /** Seeds everything random in the game (the browser picks it once, at first launch). */
  seed: number;
  /** The kind of pet the player likes best. */
  kind: Kind;
  /** The player's in-game name, already through the name filter. */
  name: string;
  look: CharacterLook;
};

/**
 * A new game from first launch: one random pet of the kind the player picked
 * (a random starting breed and sex, picked with the seeded random), in the
 * habitat it needs at the center of the home map, plus starting coins and a
 * supply of its food.
 */
export function createNewGame(options: NewGame): World {
  const world = new World(options.seed);
  const random = world.random;
  world.player.setName(options.name);
  world.player.look = options.look;
  world.wallet.earn(STARTING_COINS);
  world.inventory.add(FOODS[options.kind].id, STARTING_FOOD);

  const starter = random.pick(STARTERS[options.kind]);
  const breed = BREEDS[starter.breed];
  if (!breed) throw new Error(`No breed ${starter.breed}`);
  const habitat = createHabitat(
    world.newId("h"),
    preset(starter.preset),
    habitatSize(starter.size),
    undefined,
    starter.gear,
  );
  habitat.cell = { q: 0, r: 0 };
  world.addHabitat(habitat);

  const pet = new Animal(
    world.newId("p"),
    random.pick(STARTER_NAMES[options.kind]),
    breed,
    Animal.randomPersonality(random),
    { sex: random.chance(0.5) ? "female" : "male", thinkOffset: 0 },
  );
  world.adopt(habitat, pet);
  return world;
}

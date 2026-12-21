import { describe, expect, test } from "bun:test";
import { LOOK_PRESETS } from "../../src/content/character.ts";
import { STARTING_COINS, STARTING_FOOD } from "../../src/content/economy.ts";
import { FOODS } from "../../src/content/shop/catalog.ts";
import { STARTERS, STARTER_KINDS } from "../../src/content/starters.ts";
import type { Kind } from "../../src/sim/entities/breed.ts";
import { createNewGame } from "../../src/sim/newGame.ts";
import type { CharacterLook } from "../../src/sim/player.ts";
import { careForAll, run } from "./helpers.ts";

const look = LOOK_PRESETS[1] as CharacterLook;
const start = (kind: Kind, seed = 7) => createNewGame({ seed, kind, name: "Robin", look });

describe("a new game from first launch", () => {
  test("starts with one pet of the picked kind, its home, coins and its food only", () => {
    for (const kind of STARTER_KINDS) {
      const world = start(kind);
      expect(world.habitats).toHaveLength(1);
      const [habitat] = world.habitats;
      expect(habitat?.cell).toEqual({ q: 0, r: 0 });
      expect(habitat?.animals).toHaveLength(1);
      const pet = habitat?.animals[0];
      expect(pet?.breed.kind).toBe(kind);
      expect(STARTERS[kind].map((s) => s.breed)).toContain(pet?.breed.id);
      expect(world.wallet.coins).toBe(STARTING_COINS);
      for (const food of Object.values(FOODS)) {
        expect(world.inventory.count(food.id)).toBe(food.kind === kind ? STARTING_FOOD : 0);
      }
      expect(world.player.name).toBe("Robin");
      expect(world.player.look).toEqual(look);
      expect(world.player.tourStep).toBe("look");
    }
  });

  test("the breed and sex are random but seeded: the same seed gives the same game", () => {
    const pets = (seed: number) => start("dog", seed).habitats[0]?.animals[0];
    expect(JSON.stringify(start("cat", 42).toJSON())).toBe(
      JSON.stringify(start("cat", 42).toJSON()),
    );
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const pet = pets(seed);
      seen.add(`${pet?.breed.id}:${pet?.sex}`);
    }
    // Both starting dog breeds, both sexes.
    expect(seen.size).toBe(4);
  });

  test("every starting pet's home suits it: a cared-for first pet stays healthy and roomy", () => {
    for (const kind of STARTER_KINDS) {
      for (let seed = 1; seed <= 6; seed++) {
        const world = start(kind, seed);
        world.inventory.add(FOODS[kind].id, 1000);
        // One game day of good care.
        run(world, world.dayNight.cycle, () => careForAll(world));
        const pet = world.habitats[0]?.animals[0];
        expect(pet?.alive).toBe(true);
        expect(pet?.state === "healthy" || pet?.state === "unhappy").toBe(true);
        expect(pet?.need("space")?.level).toBe("ok");
      }
    }
  });
});

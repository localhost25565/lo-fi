import { describe, expect, test } from "bun:test";
import { MEDICINE } from "../../src/content/economy.ts";
import { habitatSize } from "../../src/content/habitats/sizes.ts";
import { canBreed } from "../../src/sim/breeding.ts";
import { Animal, PERSONALITIES } from "../../src/sim/entities/animal.ts";
import { World } from "../../src/sim/world.ts";
import { ALL_BREEDS, SEED, breed, careForAll, homeFor, run, runUntil, stock } from "./helpers.ts";

/** A pair of a breed in a big enough home, well cared for. */
function pair(breedId: string, size?: string) {
  const world = stock(new World(SEED));
  const habitat = world.addHabitat(homeFor(world, breedId));
  if (size) habitat.resize(habitatSize(size));
  const mother = world.adopt(
    habitat,
    new Animal("m", "Mum", breed(breedId), "lazy", { sex: "female" }),
  );
  const father = world.adopt(
    habitat,
    new Animal("f", "Dad", breed(breedId), "lazy", { sex: "male" }),
  );
  return { world, habitat, mother, father };
}

describe("aging and growing up", () => {
  test("pets from the shop are grown up; babies grow up over their breed's growing time", () => {
    const world = stock(new World(SEED));
    const habitat = world.addHabitat(homeFor(world, "persian"));
    const adult = world.adopt(habitat, new Animal("a", "A", breed("persian"), "lazy"));
    const baby = world.adopt(habitat, new Animal("b", "B", breed("persian"), "lazy", { age: 0 }));
    expect(adult.isBaby).toBe(false);
    expect(baby.isBaby).toBe(true);
    expect(baby.size).toBe(breed("persian").growth.birthSize);
    const days = breed("persian").growth.adultAge;
    const halfway = (days / 2) * world.dayNight.cycle;
    run(world, halfway, () => careForAll(world));
    expect(baby.growth).toBeCloseTo(0.5, 2);
    expect(baby.size).toBeGreaterThan(breed("persian").growth.birthSize);
    expect(baby.size).toBeLessThan(1);
    const grown = runUntil(
      world,
      halfway + 5,
      () => !baby.isBaby,
      () => careForAll(world),
    );
    expect(grown).toBeGreaterThan(0);
    expect(world.events.some((e) => e.type === "grownUp" && e.animalId === "b")).toBe(true);
  });

  test("babies eat more often and take less space than adults", () => {
    const world = new World(SEED);
    const habitat = world.addHabitat(homeFor(world, "persian"));
    const adult = world.adopt(habitat, new Animal("a", "A", breed("persian"), "lazy"));
    const baby = world.adopt(habitat, new Animal("b", "B", breed("persian"), "lazy", { age: 0 }));
    adult.food.set(1);
    baby.food.set(1);
    run(world, 60);
    expect(1 - baby.food.value).toBeGreaterThan(1 - adult.food.value);
    expect(baby.spaceScale).toBeLessThan(adult.spaceScale);
  });

  test("no pet dies of old age: a well-cared-for old pet stays healthy", () => {
    const world = stock(new World(SEED));
    const habitat = world.addHabitat(homeFor(world, "betta"));
    const old = world.adopt(habitat, new Animal("o", "Old", breed("betta"), "lazy", { age: 500 }));
    run(world, 1200, () => careForAll(world));
    expect(old.alive).toBe(true);
    expect(old.state).toBe("healthy");
    expect(old.age).toBeGreaterThan(501);
  });
});

describe("babies", () => {
  test("every starting breed breeds in captivity in real life, so its data says how", () => {
    for (const id of ALL_BREEDS) expect(breed(id).breeding).toBeDefined();
  });

  test("a healthy grown-up pair in a home with room has young, which can be kept", () => {
    const { world, habitat, mother } = pair("budgie", "aviary4");
    const born = runUntil(
      world,
      20 * world.dayNight.cycle,
      () => habitat.animals.length > 2,
      () => careForAll(world),
    );
    expect(born).toBeGreaterThan(0);
    const babies = habitat.animals.filter((a) => a.isBaby);
    const [min, max] = breed("budgie").breeding!.litter;
    expect(babies.length).toBeGreaterThanOrEqual(min);
    expect(babies.length).toBeLessThanOrEqual(max);
    for (const baby of babies) {
      expect(baby.breed).toBe(mother.breed);
      expect(baby.age).toBeLessThan(0.1);
    }
    expect(mother.breedRest).toBeGreaterThan(0);
    // Born only into room they'll still have once grown: the home stays comfortable.
    for (const baby of babies) baby.age = breed("budgie").growth.adultAge;
    expect(habitat.spaceRatio).toBeGreaterThanOrEqual(1);
    expect(world.events.some((e) => e.type === "born")).toBe(true);
    // Babies are named by the player, through the name filter.
    expect(world.renamePet(babies[0]!.id, "Pip Squeak")).toEqual({ ok: true, value: "Pip Squeak" });
    expect(world.renamePet(babies[0]!.id, "f u c k")).toEqual({ ok: false, reason: "name" });
  });

  test("no young without a pair, while young, while unwell, or without room", () => {
    const two = (a: "female" | "male", b: "female" | "male") => {
      const world = new World(SEED);
      const habitat = world.addHabitat(homeFor(world, "persian"));
      // 45 m²: room for two grown cats and one more.
      habitat.resize(habitatSize("room45"));
      const first = world.adopt(
        habitat,
        new Animal("a", "A", breed("persian"), "lazy", { sex: a }),
      );
      world.adopt(habitat, new Animal("b", "B", breed("persian"), "lazy", { sex: b }));
      return { habitat, first };
    };
    const ok = two("female", "male");
    expect(canBreed(ok.first, ok.habitat)).toBe(true);
    const sisters = two("female", "female");
    expect(canBreed(sisters.first, sisters.habitat)).toBe(false);
    // A male can't be the mother.
    const reversed = two("male", "female");
    expect(canBreed(reversed.first, reversed.habitat)).toBe(false);
    // Too young.
    const young = two("female", "male");
    young.first.age = 1;
    expect(canBreed(young.first, young.habitat)).toBe(false);
    // Unwell: hungry and unhappy.
    const hungry = two("female", "male");
    hungry.first.food.set(0);
    hungry.first.updateHealth(1);
    expect(canBreed(hungry.first, hungry.habitat)).toBe(false);
    // No room: a kitten already here will need the last 15 m² once it's grown.
    const full = two("female", "male");
    full.habitat.add(new Animal("c", "C", breed("persian"), "lazy", { age: 0 }));
    expect(canBreed(full.first, full.habitat)).toBe(false);
  });

  test("a cramped pair is stressed, so it never has young", () => {
    // Two goldfish need 150 gal to be comfortable: in 125 gal they're cramped.
    const { world, habitat } = pair("goldfish");
    expect(habitat.spaceRatio).toBeLessThan(1);
    run(world, 3 * world.dayNight.cycle, () => careForAll(world));
    expect(habitat.animals.length).toBe(2);
  });
});

describe("getting better", () => {
  test("medicine from the shop is only for sick pets, and speeds recovery once the cause is fixed", () => {
    const recover = (medicine: boolean) => {
      const world = stock(new World(SEED));
      const habitat = world.addHabitat(homeFor(world, "husky"));
      const pet = world.adopt(habitat, new Animal("p", "P", breed("husky"), "lazy"));
      world.inventory.add("medicine", 1);
      expect(world.giveMedicine("p")).toEqual({ ok: false, reason: "not-sick" });
      habitat.dirt = 1;
      runUntil(world, 3000, () => pet.state === "sick");
      if (medicine) expect(world.giveMedicine("p").ok).toBe(true);
      world.clean(habitat.id, 1000);
      return runUntil(
        world,
        3000,
        () => pet.state === "healthy",
        () => careForAll(world),
      );
    };
    const withMedicine = recover(true);
    const without = recover(false);
    expect(withMedicine).toBeGreaterThan(0);
    expect(without).toBeGreaterThan(0);
    expect(withMedicine).toBeLessThan(without);
  });

  test("medicine never heals a pet whose needs are still unmet", () => {
    const world = new World(SEED);
    const habitat = world.addHabitat(homeFor(world, "persian"));
    const pet = world.adopt(habitat, new Animal("p", "P", breed("persian"), "lazy"));
    habitat.dirt = 1;
    runUntil(world, 3000, () => pet.state === "sick");
    world.inventory.add("medicine", 1);
    expect(world.giveMedicine("p").ok).toBe(true);
    const health = pet.health;
    run(world, 60);
    expect(pet.health).toBeLessThan(health);
    expect(pet.medicine).toBeLessThanOrEqual(MEDICINE.days);
  });
});

describe("personalities", () => {
  test("change behavior, never needs: every personality has the same needs", () => {
    const needs = PERSONALITIES.map((personality) =>
      new Animal("p", "P", breed("goldenRetriever"), personality).needs.map((n) => ({
        id: n.id,
        low: n.low,
        high: n.high,
        weight: n.weight,
      })),
    );
    for (const list of needs) expect(list).toEqual(needs[0]!);
  });

  test("shy pets keep to the back; curious ones come to the front", () => {
    const averageZ = (personality: (typeof PERSONALITIES)[number]) => {
      const world = stock(new World(SEED));
      const habitat = world.addHabitat(homeFor(world, "persian"));
      const pet = world.adopt(habitat, new Animal("p", "P", breed("persian"), personality));
      let total = 0;
      let samples = 0;
      run(world, 250, () => {
        careForAll(world);
        total += pet.position.z;
        samples++;
      });
      return total / samples;
    };
    expect(averageZ("curious")).toBeGreaterThan(averageZ("shy"));
  });
});

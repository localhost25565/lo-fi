import { describe, expect, test } from "bun:test";
import { PORTION, REFUSE_FOOD_ABOVE } from "../../src/sim/entities/animal.ts";
import type { Animal } from "../../src/sim/entities/animal.ts";
import type { LifeState } from "../../src/sim/entities/entity.ts";
import type { Habitat } from "../../src/sim/habitats/habitat.ts";
import type { World } from "../../src/sim/world.ts";
import { ALL_BREEDS, breed, petWorld, run, runUntil } from "./helpers.ts";

/** Drops `portions` of food right where the pet is. */
function feedAt(world: World, habitat: Habitat, pet: Animal, portions: number): void {
  for (let i = 0; i < portions; i++) world.feed(habitat.id, pet.position.x, pet.position.z);
}

/** Feeds and cleans like a good carer: the right amount when hungry, a clean home. */
function care(world: World, habitat: Habitat, pet: Animal): void {
  if (pet.food.value < 0.5 && habitat.foodLeft === 0) feedAt(world, habitat, pet, 2);
  if (habitat.dirt > 0.2) world.clean(habitat.id, 100);
}

describe("needs over time", () => {
  test("a pet gets hungry at its breed's pace, faster for more meals a day", () => {
    const dog = petWorld(["goldenRetriever"]);
    const fish = petWorld(["betta"]);
    const dogStart = dog.pets[0]!.food.value;
    const fishStart = fish.pets[0]!.food.value;
    run(dog.world, 120);
    run(fish.world, 120);
    const dogDrop = dogStart - dog.pets[0]!.food.value;
    const fishDrop = fishStart - fish.pets[0]!.food.value;
    // Two meals a day against one: the dog's food need falls twice as fast.
    expect(dogDrop).toBeCloseTo(2 * fishDrop, 2);
    expect(dogDrop).toBeCloseTo((0.4 * 2 * 120) / 600, 2);
  });

  test("pets dirty their home, and cleaning it makes it clean again", () => {
    const { world, habitat } = petWorld(["persian", "britishShorthair"]);
    run(world, 300);
    expect(habitat.dirt).toBeGreaterThan(0.05);
    world.clean(habitat.id, 100);
    expect(habitat.dirt).toBe(0);
  });

  test("a well-cared-for pet of every breed stays healthy for days", () => {
    for (const id of ALL_BREEDS) {
      // Birds are flock animals: a well-cared-for bird has company.
      const friend = breed(id).kind === "bird" ? ["budgie"] : [];
      const { world, habitat, pets } = petWorld([id, ...friend]);
      const pet = pets[0]!;
      const seen = new Set<LifeState>();
      const startAge = pet.age;
      run(world, 3000, () => {
        care(world, habitat, pet);
        seen.add(pet.state);
      });
      expect({ id, sick: seen.has("sick") || seen.has("dying") || seen.has("dead") }).toEqual({
        id,
        sick: false,
      });
      expect(pet.health).toBeGreaterThan(0.9);
      expect(pet.age - startAge).toBeCloseTo(5, 1);
    }
  });

  test("a hungry pet goes to food dropped for it and eats it", () => {
    const { world, habitat, pets } = petWorld(["husky"]);
    const pet = pets[0]!;
    pet.food.set(0.4);
    world.feed(habitat.id, 2, 2);
    run(world, 30);
    expect(habitat.foodLeft).toBe(0);
    expect(pet.food.value).toBeGreaterThan(0.4 + PORTION * 0.8);
  });
});

describe("overfeeding", () => {
  test("pets eat what they're given, past full, and too much food harms them", () => {
    const { world, habitat, pets } = petWorld(["britishShorthair"]);
    const pet = pets[0]!;
    feedAt(world, habitat, pet, 6);
    run(world, 40);
    expect(pet.food.value).toBeGreaterThan(1.15);
    expect(pet.food.value).toBeLessThanOrEqual(REFUSE_FOOD_ABOVE + 0.01);
    expect(pet.state).toBe("unhappy");
    expect(pet.worstNeed).toBe("food");
    const health = pet.health;
    run(world, 20);
    expect(pet.health).toBeLessThan(health);
  });

  test("kept overfed, a pet gets sick; breeds that gain weight easily suffer more", () => {
    const overfeed = (id: string) => {
      const { world, habitat, pets } = petWorld([id]);
      const pet = pets[0]!;
      run(world, 600, () => {
        if (habitat.foodLeft < PORTION) feedAt(world, habitat, pet, 1);
      });
      return pet;
    };
    const shorthair = overfeed("britishShorthair");
    const persian = overfeed("persian");
    expect(shorthair.state).toBe("sick");
    expect(shorthair.health).toBeLessThan(persian.health);
  });

  test("in a tank, food the fish can't eat spoils and fouls the water", () => {
    const fed = petWorld(["betta"]);
    const overfed = petWorld(["betta"]);
    feedAt(fed.world, fed.habitat, fed.pets[0]!, 1);
    feedAt(overfed.world, overfed.habitat, overfed.pets[0]!, 12);
    run(fed.world, 200);
    run(overfed.world, 200);
    expect(overfed.habitat.foodLeft).toBe(0);
    expect(overfed.habitat.dirt).toBeGreaterThan(fed.habitat.dirt + 0.1);
  });
});

describe("sickness and recovery", () => {
  test("a starved pet gets sick, then recovers once it's fed the right amount", () => {
    const { world, habitat, pets } = petWorld(["goldenRetriever"]);
    const pet = pets[0]!;
    const took = runUntil(
      world,
      3000,
      () => pet.state === "sick",
      () => {
        if (habitat.dirt > 0.2) world.clean(habitat.id, 100);
      },
    );
    expect(took).toBeGreaterThan(600);
    expect(pet.worstNeed).toBe("food");
    const states: LifeState[] = [];
    run(world, 1500, () => {
      care(world, habitat, pet);
      if (states.at(-1) !== pet.state) states.push(pet.state);
    });
    expect(pet.state).toBe("healthy");
    expect(pet.health).toBeGreaterThan(0.9);
    expect(states).not.toContain("dead");
  });

  test("fish sick from dirty water recover after the tank is cleaned", () => {
    const { world, habitat, pets } = petWorld(["goldfish"], { filter: false });
    const pet = pets[0]!;
    const took = runUntil(
      world,
      6000,
      () => pet.state === "sick",
      () => {
        if (pet.food.value < 0.5 && habitat.foodLeft === 0) feedAt(world, habitat, pet, 2);
      },
    );
    expect(took).toBeGreaterThan(600);
    expect(pet.worstNeed).toBe("water");
    run(world, 1500, () => care(world, habitat, pet));
    expect(pet.state).toBe("healthy");
  });

  test("a betta in a bowl with no heater is too cold; with one it's fine", () => {
    const cold = petWorld(["betta"], { heater: false });
    const warm = petWorld(["betta"], { heater: true });
    for (const w of [cold, warm]) run(w.world, 60, () => care(w.world, w.habitat, w.pets[0]!));
    expect(cold.pets[0]!.worstNeed).toBe("warmth");
    expect(cold.pets[0]!.state).toBe("unhappy");
    expect(warm.pets[0]!.state).toBe("healthy");
  });
});

describe("warning signs always come before death", () => {
  type Neglect = "starve" | "overfeed" | "filth";
  const neglect = (world: World, habitat: Habitat, pet: Animal, how: Neglect) => {
    if (how === "overfeed" && habitat.foodLeft < PORTION) feedAt(world, habitat, pet, 2);
    if (how === "filth" && pet.food.value < 0.5 && habitat.foodLeft === 0)
      feedAt(world, habitat, pet, 2);
  };

  for (const how of ["starve", "overfeed", "filth"] as const) {
    test(`every breed, neglected (${how}): growing signs, in order, with time to act`, () => {
      for (const id of ALL_BREEDS) {
        const { world, habitat, pets } = petWorld([id], { filter: how !== "filth" });
        const pet = pets[0]!;
        let firstSign = -1;
        const entered = new Map<LifeState, number>();
        const order: LifeState[] = [];
        run(world, 20000, (second) => {
          if (!pet.alive && entered.has("dead")) return;
          neglect(world, habitat, pet, how);
          if (firstSign < 0 && pet.signLevel > 0) firstSign = second;
          if (order.at(-1) !== pet.state) {
            order.push(pet.state);
            entered.set(pet.state, second);
          }
        });
        // Neglected long enough, every breed dies of it…
        const died = entered.get("dead") ?? -1;
        expect({ id, how, died: died > 0 }).toEqual({ id, how, died: true });
        // Each state shows, in order, and none is skipped on the way down.
        expect({ id, how, order: order.filter((s, i) => order.indexOf(s) === i) }).toEqual({
          id,
          how,
          order: ["healthy", "unhappy", "sick", "dying", "dead"],
        });
        // A full game day at least between the first sign and death, and minutes while dying.
        expect(died - firstSign).toBeGreaterThanOrEqual(600);
        expect(died - (entered.get("dying") ?? died)).toBeGreaterThanOrEqual(200);
        // The UI was told: a sign and each state change came before the death.
        const forPet = world.events.filter((e) => "animalId" in e && e.animalId === pet.id);
        const deathAt = forPet.findIndex((e) => e.type === "state" && e.state === "dead");
        expect(forPet.slice(0, deathAt).some((e) => e.type === "sign")).toBe(true);
        expect(
          forPet.filter((e) => e.type === "state").map((e) => (e.type === "state" ? e.state : "")),
        ).toContain("dying");
      }
    });
  }

  test("a pet starved and never cleaned does die, and stays dead", () => {
    const { world, pets } = petWorld(["husky"]);
    run(world, 5000);
    expect(pets[0]!.state).toBe("dead");
    expect(pets[0]!.cause).toBe("food");
    const position = { ...pets[0]!.position };
    run(world, 100);
    expect(pets[0]!.position).toEqual(position);
  });

  test("the same seed gives the same story", () => {
    const story = () => {
      const { world, pets } = petWorld(["budgie", "cockatiel"]);
      run(world, 900);
      return pets.map((p) => [p.position.x, p.position.z, p.health, p.state]);
    };
    expect(story()).toEqual(story());
  });
});

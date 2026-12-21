import { describe, expect, test } from "bun:test";
import { aviary, backyard, bettaBowl, livingRoom } from "../../src/content/habitats/presets.ts";
import { habitatSize } from "../../src/content/habitats/sizes.ts";
import { TANK_SIZES, tankSize } from "../../src/content/habitats/tanks.ts";
import { Animal } from "../../src/sim/entities/animal.ts";
import { Cage } from "../../src/sim/habitats/cage.ts";
import { House } from "../../src/sim/habitats/house.ts";
import { Tank } from "../../src/sim/habitats/tank.ts";
import { Yard } from "../../src/sim/habitats/yard.ts";
import { createSandbox } from "../../src/sim/sandbox.ts";
import { World } from "../../src/sim/world.ts";
import { SEED, breed, run, stock } from "./helpers.ts";

const tankOf = (sizeId: string, gear = { heater: false, filter: true }) => {
  const size = tankSize(sizeId);
  return new Tank("t", bettaBowl, size, gear);
};

describe("habitat size limits", () => {
  test("a betta can live in the 5 gal bowl; a goldfish can't (the bowl is a myth)", () => {
    expect(tankOf("bowl5").canHouse(breed("betta"))).toEqual({ ok: true, cramped: false });
    expect(tankOf("bowl5").canHouse(breed("goldfish"))).toEqual({ ok: false, reason: "too-small" });
    expect(tankOf("tank15").canHouse(breed("goldfish"))).toEqual({
      ok: false,
      reason: "too-small",
    });
  });

  test("between minimum and comfortable size, a pet can live there but it's cramped", () => {
    expect(tankOf("tank40").canHouse(breed("goldfish"))).toEqual({ ok: true, cramped: true });
    expect(tankOf("tank125").canHouse(breed("goldfish"))).toEqual({ ok: true, cramped: false });
  });

  test("tank sizes grow in real gallons and liters", () => {
    expect(TANK_SIZES.map((t) => t.gallons)).toEqual([5, 15, 40, 125]);
    for (const tank of TANK_SIZES) expect(tank.liters / tank.gallons).toBeCloseTo(3.785, 0);
  });

  test("pets only live where their needs are met: fish need water, cats live indoors", () => {
    const yard = new Yard("y", backyard, habitatSize("yard90"));
    expect(yard.canHouse(breed("persian"))).toEqual({ ok: false, reason: "wrong-home" });
    expect(new House("h", livingRoom, habitatSize("room30")).canHouse(breed("betta"))).toEqual({
      ok: false,
      reason: "wrong-home",
    });
    expect(new House("h", livingRoom, habitatSize("room30")).canHouse(breed("budgie"))).toEqual({
      ok: false,
      reason: "wrong-home",
    });
    expect(new Cage("c", aviary, habitatSize("cage1")).canHouse(breed("budgie")).ok).toBe(true);
  });

  test("overcrowding: each pet takes space, and a full habitat takes no more", () => {
    const room = new House("h", livingRoom, habitatSize("room30"));
    const add = (id: string) =>
      room.add(new Animal(`p${room.animals.length}`, "Pet", breed(id), "lazy"));
    add("persian");
    expect(room.canHouse(breed("britishShorthair"))).toEqual({ ok: true, cramped: false });
    add("britishShorthair");
    expect(room.canHouse(breed("persian"))).toEqual({ ok: true, cramped: true });
    add("persian");
    expect(room.canHouse(breed("persian"))).toEqual({ ok: false, reason: "full" });
    expect(() => add("persian")).toThrow();
  });

  test("a cramped pet gets stressed, then sick", () => {
    const world = stock(new World(SEED));
    const tank = world.addHabitat(tankOf("tank40"));
    const fish = world.adopt(tank, new Animal("p", "Fish", breed("goldfish"), "lazy"));
    const states = new Set<string>();
    run(world, 2500, () => {
      if (fish.food.value < 0.5 && tank.foodLeft === 0) world.feed(tank.id, 0, 0);
      tank.clean(1);
      if (tank.waterQuality < 0.8) world.changeWater(tank.id);
      states.add(fish.state);
    });
    expect(states.has("unhappy")).toBe(true);
    expect(fish.worstNeed).toBe("space");
    expect(states.has("sick")).toBe(true);
  });

  test("a filter and a bigger tank keep the water clean longer", () => {
    const soilingAfterADay = (sizeId: string, filter: boolean) => {
      const world = new World(SEED);
      const tank = world.addHabitat(tankOf(sizeId, { heater: true, filter }));
      world.adopt(tank, new Animal("p", "Fish", breed("betta"), "lazy"));
      run(world, 600);
      return tank.soiling;
    };
    expect(soilingAfterADay("bowl5", true)).toBeLessThan(soilingAfterADay("bowl5", false));
    expect(soilingAfterADay("tank15", true)).toBeLessThan(soilingAfterADay("bowl5", true));
  });
});

describe("the sandbox", () => {
  test("starts with all eight starting animals, each in a suitable, uncramped home", () => {
    const world = createSandbox();
    const pets = world.habitats.flatMap((h) => h.animals);
    expect(pets.map((p) => p.breed.id).sort()).toEqual([
      "betta",
      "britishShorthair",
      "budgie",
      "cockatiel",
      "goldenRetriever",
      "goldfish",
      "husky",
      "persian",
    ]);
    for (const habitat of world.habitats) expect(habitat.spaceRatio).toBeGreaterThanOrEqual(1);
  });

  test("is the same on every run", () => {
    const a = createSandbox();
    const b = createSandbox();
    for (let i = 0; i < 600; i++) {
      a.step(1 / 60);
      b.step(1 / 60);
    }
    expect(JSON.stringify(a.habitats.flatMap((h) => h.animals))).toBe(
      JSON.stringify(b.habitats.flatMap((h) => h.animals)),
    );
  });
});

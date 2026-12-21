import { describe, expect, test } from "bun:test";
import { ALLOWANCE } from "../../src/content/economy.ts";
import { HABITAT_SIZES } from "../../src/content/habitats/sizes.ts";
import { FOODS } from "../../src/content/shop/catalog.ts";
import { Inventory, Wallet } from "../../src/sim/economy.ts";
import { Animal } from "../../src/sim/entities/animal.ts";
import type { Tank } from "../../src/sim/habitats/tank.ts";
import { createSandbox } from "../../src/sim/sandbox.ts";
import type { WorldEvent } from "../../src/sim/step.ts";
import { World } from "../../src/sim/world.ts";
import { breed, careForAll, homeFor, petWorld, run, stock } from "./helpers.ts";

type Payday = Extract<WorldEvent, { type: "allowance" }> & { time: number };

/** Runs whole seconds, collecting allowance paydays (and letting `each` act every second). */
function paydays(world: World, seconds: number, each?: () => void): Payday[] {
  const days: Payday[] = [];
  run(world, seconds, () => {
    each?.();
    for (const event of world.events) {
      if (event.type === "allowance") days.push({ ...event, time: world.time });
    }
    world.events.length = 0;
  });
  return days;
}

describe("allowance", () => {
  test("parents pay once a game day, between morning and afternoon", () => {
    const world = createSandbox();
    stock(world);
    const days = paydays(world, 3 * world.dayNight.cycle, () => careForAll(world));
    expect(days.length).toBe(3);
    for (const day of days) {
      const hour = world.dayNight.hour(day.time);
      expect(hour).toBeGreaterThanOrEqual(ALLOWANCE.earliestHour);
      expect(hour).toBeLessThanOrEqual(ALLOWANCE.latestHour + 0.05);
    }
    const dayNumbers = days.map((d) => world.dayNight.day(d.time));
    expect(new Set(dayNumbers).size).toBe(3);
  });

  test("the time they come is seeded: the same game pays at the same moments", () => {
    const times = (seed: number) => {
      const world = new World(seed);
      return paydays(world, 2 * world.dayNight.cycle).map((d) => d.time);
    };
    expect(times(7)).toEqual(times(7));
    expect(times(7)).not.toEqual(times(8));
  });

  test("good care earns more than neglect, and the coins land in the wallet", () => {
    const cared = createSandbox();
    const neglected = createSandbox();
    stock(cared);
    const good = paydays(cared, 2 * cared.dayNight.cycle, () => careForAll(cared));
    const bad = paydays(neglected, 2 * neglected.dayNight.cycle);
    expect(good.length).toBe(2);
    expect(bad.length).toBe(2);
    // The second day shows the difference: neglected pets are hungry, sick, their homes dirty.
    expect(good[1]!.amount).toBeGreaterThan(bad[1]!.amount);
    expect(good[1]!.care).toBeGreaterThan(0.9);
    expect(bad[1]!.care).toBeLessThan(good[1]!.care);
    const start = createSandbox().wallet.coins;
    expect(neglected.wallet.coins).toBe(start + bad[0]!.amount + bad[1]!.amount);
  });

  test("the amount follows the data: base, each pet's care and each home's cleanliness", () => {
    const { world, habitat } = petWorld(["husky"]);
    habitat.dirt = 0;
    const pay = world.allowance.amount(world.habitats);
    expect(pay.amount).toBe(ALLOWANCE.base + ALLOWANCE.perPet + ALLOWANCE.perHabitat);
    expect(pay.care).toBe(1);
  });
});

describe("wallet and supplies", () => {
  test("the wallet never goes below zero", () => {
    const wallet = new Wallet(10);
    expect(wallet.spend(11)).toBe(false);
    expect(wallet.coins).toBe(10);
    expect(wallet.spend(10)).toBe(true);
    expect(wallet.coins).toBe(0);
  });

  test("feeding uses the right food from supplies, and stops when it runs out", () => {
    const world = new World(1);
    const habitat = world.addHabitat(homeFor(world, "husky"));
    world.adopt(habitat, new Animal("p1", "Koda", breed("husky"), "lazy"));
    world.inventory.add(FOODS.dog.id, 2);
    world.inventory.add(FOODS.cat.id, 50);
    expect(world.feed(habitat.id, 0, 0)).toBe("fed");
    expect(world.feed(habitat.id, 1, 0)).toBe("fed");
    expect(world.feed(habitat.id, 2, 0)).toBe("no-food");
    expect(world.inventory.count(FOODS.cat.id)).toBe(50);
    expect(world.buyFood("dog")).toEqual({ ok: false, reason: "price" });
    world.wallet.earn(FOODS.dog.price);
    expect(world.buyFood("dog").ok).toBe(true);
    expect(world.inventory.count(FOODS.dog.id)).toBe(FOODS.dog.portions);
    expect(world.wallet.coins).toBe(0);
  });

  test("an inventory only keeps what's owned", () => {
    const inventory = new Inventory();
    inventory.add("medicine", 1);
    expect(inventory.use("medicine")).toBe(true);
    expect(inventory.use("medicine")).toBe(false);
    expect(inventory.toJSON()).toEqual({});
  });
});

describe("the shop", () => {
  const rich = () => {
    const world = createSandbox();
    world.wallet.earn(100000);
    return world;
  };
  const tankWith = (world: World, name: string) =>
    world.habitats.find((h) => h.name === name) as Tank;

  test("buys a pet, named and paid for, into a home that suits it", () => {
    const world = createSandbox();
    world.wallet.earn(breed("budgie").price);
    const cage = world.habitats.find((h) => h.kind === "cage")!;
    const coins = world.wallet.coins;
    const result = world.buyPet("budgie", cage.id, "  Sunny  ", "male");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.name).toBe("Sunny");
    expect(result.value.sex).toBe("male");
    expect(result.value.habitat).toBe(cage);
    expect(world.wallet.coins).toBe(coins - breed("budgie").price);
  });

  test("won't sell a pet for a home below its minimum size (no goldfish for the bowl)", () => {
    const world = rich();
    const bowl = tankWith(world, "Betta bowl");
    const coins = world.wallet.coins;
    expect(world.buyPet("goldfish", bowl.id, "Bubbles", "female")).toEqual({
      ok: false,
      reason: "too-small",
    });
    expect(world.wallet.coins).toBe(coins);
  });

  test("won't overstock: a home that's full takes no more", () => {
    const world = rich();
    const bowl = tankWith(world, "Betta bowl");
    // A betta needs the whole 5 gallons.
    expect(world.buyPet("betta", bowl.id, "Two", "female")).toEqual({ ok: false, reason: "full" });
    const room = world.habitats.find((h) => h.kind === "house")!;
    expect(world.buyPet("persian", room.id, "Third", "female").ok).toBe(true);
    expect(world.buyPet("persian", room.id, "Fourth", "female")).toEqual({
      ok: false,
      reason: "full",
    });
  });

  test("won't sell a pet for the wrong kind of home, or without the coins, or with a rude name", () => {
    const world = createSandbox();
    const yard = world.habitats.find((h) => h.kind === "yard")!;
    const room = world.habitats.find((h) => h.kind === "house")!;
    expect(world.buyPet("betta", yard.id, "Fin", "male")).toEqual({
      ok: false,
      reason: "wrong-home",
    });
    expect(world.buyPet("husky", yard.id, "Snow", "male")).toEqual({ ok: false, reason: "price" });
    world.wallet.earn(1000);
    expect(world.buyPet("persian", room.id, "sh1t", "male")).toEqual({ ok: false, reason: "name" });
  });

  test("upgrades a tank step by step: 5 gal bowl, 15, 40, then 125 gal", () => {
    const world = rich();
    const bowl = tankWith(world, "Betta bowl");
    const sizes = [bowl.tankSize.gallons];
    while (world.buyUpgrade(bowl.id).ok) sizes.push(bowl.tankSize.gallons);
    expect(sizes).toEqual([5, 15, 40, 125]);
    expect(world.buyUpgrade(bowl.id)).toEqual({ ok: false, reason: "biggest" });
    // Now there's room for a goldfish (and its minimum size is met).
    expect(world.buyPet("goldfish", bowl.id, "Goldie", "female").ok).toBe(true);
  });

  test("upgrades cost their price, and other habitats grow too", () => {
    const world = createSandbox();
    const yard = world.habitats.find((h) => h.kind === "yard")!;
    const next = HABITAT_SIZES.yard[1]!;
    expect(world.buyUpgrade(yard.id)).toEqual({ ok: false, reason: "price" });
    world.wallet.earn(next.price);
    const coins = world.wallet.coins;
    expect(world.buyUpgrade(yard.id).ok).toBe(true);
    expect(yard.size).toBe(next.size);
    expect(yard.spec.width).toBe(next.width);
    expect(world.wallet.coins).toBe(coins - next.price);
  });

  test("tank gear: a heater and a filter, each once, only for tanks", () => {
    const world = rich();
    const tank = tankWith(world, "Goldfish tank");
    const yard = world.habitats.find((h) => h.kind === "yard")!;
    expect(world.buyGear(tank.id, "heater").ok).toBe(true);
    expect(tank.gear.heater).toBe(true);
    expect(world.buyGear(tank.id, "heater")).toEqual({ ok: false, reason: "has-gear" });
    expect(world.buyGear(tank.id, "filter")).toEqual({ ok: false, reason: "has-gear" });
    expect(world.buyGear(yard.id, "heater")).toEqual({ ok: false, reason: "not-tank" });
  });
});

import { describe, expect, test } from "bun:test";
import { World } from "../../src/sim/world.ts";
import {
  TRADE_LIMITS,
  checkAsk,
  checkGoods,
  checkTradePet,
  isTradeableItem,
  matchesAsk,
} from "../../src/sim/trade.ts";
import { DT, homeFor, petWorld } from "./helpers.ts";

/** Runs a world until a pet is sick (nothing fed, nothing cleaned). */
function makeSick(world: World, id: string): void {
  const pet = world.animal(id);
  for (let i = 0; i < 400_000 && pet?.state !== "sick"; i++) world.step(DT);
}

describe("giving", () => {
  test("takes pets, items and coins out of the game, all or nothing", () => {
    const { world, habitat, pets } = petWorld(["persian"]);
    const pet = pets[0]!;
    world.wallet.earn(50);
    world.inventory.add("medicine", 2);
    const coins = world.wallet.coins;

    const tooMuch = world.give({ pets: [pet.id], items: { medicine: 3 }, coins: 10 });
    expect(tooMuch).toEqual({ ok: false, reason: "none-left" });
    expect(habitat.animals).toContain(pet);
    expect(world.wallet.coins).toBe(coins);

    const given = world.give({ pets: [pet.id], items: { medicine: 2 }, coins: 10 });
    expect(given.ok).toBe(true);
    if (!given.ok) return;
    expect(given.value.pets.map((p) => p.name)).toEqual([pet.name]);
    expect(given.value.items).toEqual({ medicine: 2 });
    expect(habitat.animals).not.toContain(pet);
    expect(world.inventory.count("medicine")).toBe(0);
    expect(world.wallet.coins).toBe(coins - 10);
  });

  test("a sick pet can't be traded, so care can't be dumped or bought", () => {
    const { world, pets } = petWorld(["betta"]);
    const pet = pets[0]!;
    makeSick(world, pet.id);
    expect(pet.state).toBe("sick");
    expect(world.give({ pets: [pet.id], items: {}, coins: 0 })).toEqual({
      ok: false,
      reason: "unwell",
    });
    expect(checkTradePet(pet.toJSON())).toEqual({ ok: false, problem: "unwell" });
  });

  test("surfaces can't be traded; food, medicine and items can", () => {
    expect(isTradeableItem("food:cat")).toBe(true);
    expect(isTradeableItem("medicine")).toBe(true);
    expect(isTradeableItem("surface:grass")).toBe(false);
    expect(isTradeableItem("item:nothing-like-this")).toBe(false);
    expect(isTradeableItem("xp")).toBe(false);
  });

  test("taking back after a failed trade restores the same pets and goods", () => {
    const { world, habitat, pets } = petWorld(["husky"]);
    const pet = pets[0]!;
    world.wallet.earn(30);
    const before = JSON.stringify(world.toJSON().pets);
    const given = world.give({ pets: [pet.id], items: {}, coins: 30 });
    if (!given.ok) throw new Error("give failed");
    world.takeBack(given.value);
    expect(habitat.animals.map((a) => a.id)).toEqual([pet.id]);
    expect(JSON.stringify(world.toJSON().pets)).toBe(before);
    expect(world.wallet.coins).toBe(30);
  });
});

describe("receiving", () => {
  test("a pet arrives as it left (not healed or fed), with a new id", () => {
    const from = petWorld(["goldenRetriever"]);
    const pet = from.pets[0]!;
    for (let i = 0; i < 2000; i++) from.world.step(DT);
    const hunger = pet.food.value;
    const given = from.world.give({ pets: [pet.id], items: { "food:dog": 3 }, coins: 0 });
    if (!given.ok) throw new Error("give failed");

    const to = new World(7);
    to.addHabitat(homeFor(to, "goldenRetriever"));
    const result = to.receive(given.value, "t1:to");
    expect(result.ok).toBe(true);
    const arrived = to.habitats[0]!.animals[0]!;
    expect(arrived.name).toBe(pet.name);
    expect(arrived.food.value).toBeCloseTo(hunger, 9);
    expect(arrived.health).toBe(pet.health);
    expect(arrived.id).not.toBe("");
    expect(to.inventory.count("food:dog")).toBe(3);
  });

  test("a delivery is received only once", () => {
    const to = new World(7);
    to.addHabitat(homeFor(to, "persian"));
    const goods = { pets: [], items: { medicine: 1 }, coins: 5 };
    to.receive(goods, "abc:from");
    to.receive(goods, "abc:from");
    expect(to.inventory.count("medicine")).toBe(1);
    expect(to.wallet.coins).toBe(5);
    // Remembered across saving and loading.
    const loaded = World.fromJSON(to.toJSON());
    loaded.receive(goods, "abc:from");
    expect(loaded.wallet.coins).toBe(5);
  });

  test("a pet with no home that suits it waits, and nothing else arrives", () => {
    const from = petWorld(["betta"]);
    from.world.wallet.earn(9);
    const given = from.world.give({ pets: [from.pets[0]!.id], items: {}, coins: 9 });
    if (!given.ok) throw new Error("give failed");
    const to = new World(7);
    to.addHabitat(homeFor(to, "persian"));
    expect(to.receive(given.value, "k")).toEqual({ ok: false, reason: "no-home" });
    expect(to.wallet.coins).toBe(0);
    expect(to.hasReceived("k")).toBe(false);
    expect(to.habitats[0]!.animals).toHaveLength(0);
  });
});

describe("checking goods as they travel", () => {
  test("pet names go through the name filter again", () => {
    const { pets } = petWorld(["budgie"]);
    const json = { ...pets[0]!.toJSON(), name: "sh1thead" };
    expect(checkTradePet(json)).toEqual({ ok: false, problem: "name" });
  });

  test("unknown breeds, odd items, too much and negative coins are refused", () => {
    const { pets } = petWorld(["budgie"]);
    const pet = pets[0]!.toJSON();
    expect(checkGoods({ pets: [{ ...pet, breed: "dragon" }] })).toEqual({
      ok: false,
      problem: "breed",
    });
    expect(checkGoods({ pets: [pet, pet] })).toEqual({ ok: false, problem: "pet" });
    expect(checkGoods({ items: { "surface:grass": 1 } })).toEqual({ ok: false, problem: "item" });
    expect(checkGoods({ items: { medicine: 0 } })).toEqual({ ok: false, problem: "count" });
    expect(checkGoods({ coins: -5 })).toEqual({ ok: false, problem: "coins" });
    expect(checkGoods({ coins: 1.5 })).toEqual({ ok: false, problem: "coins" });
    expect(checkGoods({ coins: TRADE_LIMITS.coins + 1 })).toEqual({ ok: false, problem: "coins" });
    expect(checkGoods({}, false)).toEqual({ ok: false, problem: "empty" });
    expect(checkAsk({ pets: ["p1", "p1"] })).toEqual({ ok: false, problem: "pet" });
  });

  test("a pet is saved again by the game's code, dropping anything extra", () => {
    const { pets } = petWorld(["cockatiel"]);
    const json = { ...pets[0]!.toJSON(), extra: "x", health: 0.9 };
    const check = checkTradePet(json);
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect("extra" in check.pet).toBe(false);
      expect(check.pet.health).toBe(0.9);
    }
  });

  test("a pet with a personality or outing the game doesn't know is refused; odd values are dropped", () => {
    const { pets } = petWorld(["husky"]);
    const json = pets[0]!.toJSON();
    const bad = { ...json, personality: '<img src=x onerror="alert(1)">' };
    expect(checkTradePet(bad)).toEqual({ ok: false, problem: "pet" });
    expect(checkTradePet({ ...json, away: "moon" })).toEqual({ ok: false, problem: "pet" });
    const odd = { ...json, sex: "<b>", heading: "north", medicine: "lots", cause: "<script>" };
    const check = checkTradePet(odd);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.pet.sex).toBeUndefined();
    expect(check.pet.heading).toBeUndefined();
    expect(check.pet.medicine).toBeUndefined();
    expect(check.pet.cause).toBeUndefined();
    // The pet that arrives runs like any other.
    const { world } = petWorld(["husky"]);
    world.receive({ pets: [check.pet], items: {}, coins: 0 });
    for (let i = 0; i < 600; i++) world.step(DT);
  });

  test("goods match an ask only when pets, items and coins are exactly those asked", () => {
    const { pets } = petWorld(["persian"]);
    const pet = pets[0]!.toJSON();
    const goods = { pets: [pet], items: { medicine: 1 }, coins: 20 };
    expect(matchesAsk(goods, { pets: [pet.id], items: { medicine: 1 }, coins: 20 })).toBe(true);
    expect(matchesAsk(goods, { pets: [pet.id], items: { medicine: 2 }, coins: 20 })).toBe(false);
    expect(matchesAsk(goods, { pets: [], items: { medicine: 1 }, coins: 20 })).toBe(false);
    expect(matchesAsk(goods, { pets: [pet.id], items: { medicine: 1 }, coins: 0 })).toBe(false);
  });
});

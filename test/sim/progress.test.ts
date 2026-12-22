import { describe, expect, test } from "bun:test";
import { HABITAT_UNLOCK_LEVELS, XP } from "../../src/content/progress.ts";
import { freeCells, neighbors, sameCell } from "../../src/sim/home/home.ts";
import { Progress, levelFor, xpForLevel } from "../../src/sim/progress/progress.ts";
import { createSandbox } from "../../src/sim/sandbox.ts";
import { careForAll, petWorld, run, stock } from "./helpers.ts";

describe("XP and levels", () => {
  test("levels follow the XP curve", () => {
    expect(levelFor(0)).toBe(1);
    for (const level of [2, 5, 10, 20, 30]) {
      expect(levelFor(xpForLevel(level))).toBe(level);
      expect(levelFor(xpForLevel(level) - 0.001)).toBe(level - 1);
    }
  });

  test("good care earns XP; neglect earns none", () => {
    const cared = stock(createSandbox());
    const neglected = createSandbox();
    run(cared, 1200, () => careForAll(cared));
    run(neglected, 1200);
    expect(cared.progress.xp).toBeGreaterThan(50);
    // Neglected pets are healthy at first (a little XP), then nothing more comes in.
    const before = neglected.progress.xp;
    run(neglected, 600);
    expect(neglected.progress.xp).toBe(before);
    expect(cared.progress.xp).toBeGreaterThan(neglected.progress.xp);
  });

  test("feeding the right amount earns XP; overfeeding doesn't", () => {
    const hungry = petWorld(["husky"]);
    hungry.pets[0]!.food.set(0.4);
    const full = petWorld(["husky"]);
    full.pets[0]!.food.set(1.1);
    for (const w of [hungry, full]) {
      const p = w.pets[0]!.position;
      w.world.feed(w.habitat.id, p.x, p.z);
      w.world.feed(w.habitat.id, p.x, p.z);
    }
    const healthyXp = (seconds: number) => (seconds / 60) * XP.perHealthyPetMinute;
    run(hungry.world, 40);
    run(full.world, 40);
    expect(hungry.world.progress.xp).toBeGreaterThan(healthyXp(40) + XP.perPortionEaten);
    expect(full.world.progress.xp).toBeLessThan(healthyXp(40) + 0.5);
  });

  test("cleaning a dirty home earns XP; scrubbing a clean one doesn't", () => {
    const { world, habitat } = petWorld(["persian"]);
    world.clean(habitat.id, 100);
    expect(world.progress.xp).toBe(0);
    habitat.dirt = 0.5;
    world.clean(habitat.id, 1000);
    expect(world.progress.xp).toBeCloseTo(XP.perFullClean * 0.5, 5);
  });

  test("XP can't be bought: spending coins never changes it", () => {
    const world = createSandbox();
    world.wallet.earn(10000);
    world.buyFood("dog");
    world.buyItem("medicine");
    world.buyUpgrade(world.habitats[0]!.id);
    expect(world.progress.xp).toBe(0);
  });

  test("a new habitat unlocks at each unlock level, and only once", () => {
    const progress = new Progress();
    expect(progress.habitatsReady).toBe(0);
    progress.earn(xpForLevel(HABITAT_UNLOCK_LEVELS[0]!));
    expect(progress.habitatsReady).toBe(1);
    progress.habitatsAdded = 1;
    expect(progress.habitatsReady).toBe(0);
    progress.earn(xpForLevel(HABITAT_UNLOCK_LEVELS[1]!) - progress.xp);
    expect(progress.habitatsReady).toBe(1);
  });

  test("leveling up is news, and says when a habitat unlocked", () => {
    const { world } = petWorld(["husky"]);
    world.progress.earn(xpForLevel(HABITAT_UNLOCK_LEVELS[0]!) - 1);
    world.clean(world.habitats[0]!.id, 0); // nothing
    world.habitats[0]!.dirt = 1;
    world.clean(world.habitats[0]!.id, 1000);
    const level = world.events.find((e) => e.type === "level");
    expect(level).toEqual({ type: "level", level: HABITAT_UNLOCK_LEVELS[0]!, newHabitat: true });
  });
});

describe("a huge XP number in a save", () => {
  test("gives its level at once, the same as counting up would", () => {
    let counted = 1;
    for (let xp = 0; xp <= xpForLevel(400); xp += 7) {
      while (xpForLevel(counted + 1) <= xp) counted++;
      expect(levelFor(xp)).toBe(counted);
    }
    // Counting up to these would take hours (the server reads every uploaded save).
    for (const xp of [1e30, 1e300]) {
      const level = levelFor(xp);
      expect(xpForLevel(level)).toBeLessThanOrEqual(xp);
      expect(level).toBeGreaterThan(1e10);
    }
    expect(levelFor(Number.MAX_VALUE)).toBeGreaterThan(1e10);
    expect(levelFor(-5)).toBe(1);
    expect(levelFor(Number.NaN)).toBe(1);
  });
});

describe("the home map", () => {
  test("a new habitat goes in a free cell next to the others, once unlocked", () => {
    const world = createSandbox();
    const free = freeCells(world.usedCells);
    expect(free.length).toBeGreaterThan(0);
    for (const cell of free) {
      expect(world.usedCells.some((used) => sameCell(used, cell))).toBe(false);
      expect(world.usedCells.some((used) => neighbors(used).some((n) => sameCell(n, cell)))).toBe(
        true,
      );
    }
    const cell = free[0]!;
    expect(world.addNewHabitat("tank", cell)).toEqual({ ok: false, reason: "not-ready" });
    world.progress.earn(xpForLevel(HABITAT_UNLOCK_LEVELS[0]!));
    expect(world.addNewHabitat("tank", { q: 9, r: 9 })).toEqual({ ok: false, reason: "cell" });
    expect(world.addNewHabitat("tank", world.usedCells[0]!)).toEqual({ ok: false, reason: "cell" });
    const added = world.addNewHabitat("tank", cell);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.value.kind).toBe("tank");
    expect(added.value.cell).toEqual(cell);
    // A new tank starts as the smallest size, with no gear.
    expect(added.value.size).toBe(5);
    expect(world.progress.habitatsReady).toBe(0);
    expect(world.addNewHabitat("tank", freeCells(world.usedCells)[0]!)).toEqual({
      ok: false,
      reason: "not-ready",
    });
  });

  test("habitats can repeat; each gets its own name", () => {
    const world = createSandbox();
    world.progress.earn(xpForLevel(HABITAT_UNLOCK_LEVELS[1]!));
    const a = world.addNewHabitat("tank", freeCells(world.usedCells)[0]!);
    const b = world.addNewHabitat("tank", freeCells(world.usedCells)[0]!);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(a.value.name).not.toBe(b.value.name);
  });
});

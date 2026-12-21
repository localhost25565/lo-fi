import { describe, expect, test } from "bun:test";
import { DayNight } from "../../src/sim/clock.ts";
import { run, petWorld } from "./helpers.ts";

describe("DayNight", () => {
  test("about 5 minutes of day and 5 of night, starting in the morning", () => {
    const cycle = new DayNight();
    expect(cycle.cycle).toBe(600);
    expect(cycle.hour(0)).toBeCloseTo(8);
    expect(cycle.isNight(0)).toBe(false);
    // Dusk at 18:00: 10 game hours after 8:00 is 250 seconds.
    expect(cycle.isNight(249)).toBe(false);
    expect(cycle.isNight(251)).toBe(true);
    expect(cycle.hour(250)).toBeCloseTo(18);
    // Dawn of the next day, 300 seconds later.
    expect(cycle.hour(550)).toBeCloseTo(6);
    expect(cycle.isNight(551)).toBe(false);
    expect(cycle.day(549)).toBe(0);
    expect(cycle.day(551)).toBe(1);
  });

  test("daylight fades smoothly, full by day and none by night", () => {
    const cycle = new DayNight();
    expect(cycle.daylight(100)).toBe(1);
    expect(cycle.daylight(400)).toBe(0);
    expect(cycle.daylight(250)).toBeCloseTo(0.5);
    let previous = cycle.daylight(200);
    for (let t = 201; t <= 300; t++) {
      const now = cycle.daylight(t);
      expect(now).toBeLessThanOrEqual(previous);
      previous = now;
    }
  });

  test("pets sleep at night and wake in the day", () => {
    const { world, pets } = petWorld(["persian"]);
    const pet = pets[0]!;
    let sleptAtNight = 0;
    let sleptByDay = 0;
    run(world, 600, (second) => {
      if (second > 270 && second < 540 && pet.isSleeping) sleptAtNight++;
      if (second > 60 && second < 230 && pet.isSleeping) sleptByDay++;
    });
    expect(sleptAtNight).toBeGreaterThan(250);
    expect(sleptByDay).toBe(0);
  });

  test("a sleeping pet rests and gets hungry more slowly", () => {
    const { world, pets } = petWorld(["britishShorthair"]);
    const pet = pets[0]!;
    run(world, 260);
    const restAtDusk = pet.rest.value;
    const foodAtDusk = pet.food.value;
    run(world, 120);
    expect(pet.rest.value).toBeGreaterThan(restAtDusk);
    const nightDrop = foodAtDusk - pet.food.value;
    run(world, 300);
    const before = pet.food.value;
    run(world, 120);
    const dayDrop = before - pet.food.value;
    expect(nightDrop).toBeLessThan(dayDrop);
  });
});

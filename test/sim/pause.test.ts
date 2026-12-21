import { describe, expect, test } from "bun:test";
import { Clock } from "../../src/sim/clock.ts";
import { FrameTimer } from "../../src/sim/frameTimer.ts";
import { createSandbox } from "../../src/sim/sandbox.ts";
import type { World } from "../../src/sim/world.ts";

/** Plays frames at the given timestamps (ms), the way the game loop does. */
function play(world: World, timer: FrameTimer, clock: Clock, frames: number[]): void {
  for (const now of frames) clock.advance(timer.tick(now), (dt) => world.step(dt));
}

describe("pausing while closed", () => {
  test("nothing advances while hidden, and the game resumes exactly where it was", () => {
    const world = createSandbox();
    const timer = new FrameTimer();
    const clock = new Clock();
    const frames = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => from + i * (1000 / 60));
    play(world, timer, clock, frames(0, 120));
    const time = world.time;
    const state = JSON.stringify(world.toJSON());

    timer.pause();
    // An hour of frames while hidden (browsers may still fire a few).
    play(world, timer, clock, [5000, 60_000, 3_600_000]);
    expect(world.time).toBe(time);
    expect(JSON.stringify(world.toJSON())).toBe(state);

    timer.resume();
    // The first frame back counts as no time; play goes on from there.
    play(world, timer, clock, [3_600_500]);
    expect(world.time).toBe(time);
    play(world, timer, clock, frames(3_600_500 + 1000 / 60, 60));
    expect(world.time).toBeCloseTo(time + 1, 1);
  });

  test("a hidden hour costs a pet nothing: no hunger, no allowance", () => {
    const world = createSandbox();
    const timer = new FrameTimer();
    const clock = new Clock();
    const pet = world.habitats[0]!.animals[0]!;
    const food = pet.food.value;
    const coins = world.wallet.coins;
    timer.tick(0);
    timer.pause();
    for (let t = 1000; t < 3_600_000; t += 1000)
      clock.advance(timer.tick(t), (dt) => world.step(dt));
    expect(pet.food.value).toBe(food);
    expect(world.wallet.coins).toBe(coins);
  });

  test("a slow frame never jumps far ahead", () => {
    const timer = new FrameTimer(0.25);
    timer.tick(0);
    expect(timer.tick(10_000)).toBe(0.25);
    expect(timer.tick(10_000)).toBe(0);
  });
});

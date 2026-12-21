import { describe, expect, test } from "bun:test";
import { Clock } from "../../src/sim/clock.ts";

// Steps are powers of two so the arithmetic is exact and the tests can't drift.
const STEP = 1 / 64;

describe("Clock", () => {
  test("runs one step per whole step of elapsed time and keeps the rest", () => {
    const clock = new Clock({ step: STEP });
    const steps: number[] = [];
    expect(clock.advance(STEP * 2.5, (dt) => steps.push(dt))).toBe(2);
    expect(steps).toEqual([STEP, STEP]);
    expect(clock.tick).toBe(2);
    expect(clock.time).toBe(STEP * 2);
    expect(clock.alpha).toBe(0.5);
  });

  test("leftover time carries into the next frame", () => {
    const clock = new Clock({ step: STEP });
    const noop = () => {};
    expect(clock.advance(STEP * 0.75, noop)).toBe(0);
    expect(clock.alpha).toBe(0.75);
    expect(clock.advance(STEP * 0.5, noop)).toBe(1);
    expect(clock.alpha).toBe(0.25);
  });

  test("the same frames always give the same steps, whatever the frame sizes add up from", () => {
    const run = (frames: number[]) => {
      const clock = new Clock({ step: STEP });
      let total = 0;
      for (const frame of frames) clock.advance(frame, () => total++);
      return { total, tick: clock.tick, alpha: clock.alpha };
    };
    const smooth = run(Array.from({ length: 64 }, () => STEP));
    const jittery = run(Array.from({ length: 32 }, (_, i) => (i % 2 ? STEP * 1.5 : STEP * 0.5)));
    expect(smooth).toEqual({ total: 64, tick: 64, alpha: 0 });
    expect(jittery).toEqual({ total: 32, tick: 32, alpha: 0 });
  });

  test("a long frame runs at most maxStepsPerFrame steps and drops the rest", () => {
    const clock = new Clock({ step: STEP, maxStepsPerFrame: 4 });
    expect(clock.advance(STEP * 10.5, () => {})).toBe(4);
    expect(clock.tick).toBe(4);
    expect(clock.alpha).toBe(0.5);
    expect(clock.dropped).toBe(STEP * 6);
  });

  test("zero, negative, NaN and infinite time run nothing", () => {
    const clock = new Clock({ step: STEP });
    for (const elapsed of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(clock.advance(elapsed, () => {})).toBe(0);
    }
    expect(clock.tick).toBe(0);
    expect(clock.alpha).toBe(0);
  });

  test("refuses a step that isn't above zero", () => {
    expect(() => new Clock({ step: 0 })).toThrow(RangeError);
  });

  test("game time survives saving and loading; defaults are left out", () => {
    const clock = new Clock({ step: STEP });
    expect(clock.toJSON()).toEqual({});
    clock.advance(STEP * 3, () => {});
    const loaded = Clock.fromJSON(JSON.parse(JSON.stringify(clock)), { step: STEP });
    expect(loaded.tick).toBe(3);
    expect(loaded.time).toBe(clock.time);
  });
});

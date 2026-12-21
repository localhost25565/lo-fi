import { describe, expect, test } from "bun:test";
import { Random } from "../../src/sim/random.ts";

function take(random: Random, count: number): number[] {
  return Array.from({ length: count }, () => random.next());
}

describe("Random", () => {
  test("the same seed gives the same sequence", () => {
    expect(take(new Random(42), 100)).toEqual(take(new Random(42), 100));
  });

  test("a known seed gives known numbers on every machine", () => {
    const random = new Random(1);
    expect([random.int(0, 1000), random.int(0, 1000), random.int(0, 1000)]).toEqual([627, 2, 527]);
  });

  test("different seeds give different sequences", () => {
    expect(take(new Random(1), 10)).not.toEqual(take(new Random(2), 10));
  });

  test("next stays in [0, 1)", () => {
    for (const n of take(new Random(7), 10_000)) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  test("int covers both ends and nothing outside", () => {
    const random = new Random(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(random.int(1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test("pick refuses an empty list", () => {
    expect(() => new Random(1).pick([])).toThrow(RangeError);
  });

  test("a saved and loaded generator continues the same sequence", () => {
    const original = new Random(99);
    take(original, 17);
    const loaded = Random.fromJSON(JSON.parse(JSON.stringify(original)));
    expect(take(loaded, 50)).toEqual(take(original, 50));
  });
});

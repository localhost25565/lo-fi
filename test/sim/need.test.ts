import { describe, expect, test } from "bun:test";
import { Need } from "../../src/sim/entities/need.ts";

describe("Need", () => {
  const food = () =>
    new Need({ id: "food", low: 0.3, high: 1.15, max: 1.6, noticeBelow: 0.42, noticeAbove: 1.02 });

  test("inside its band it's fine and does no harm", () => {
    const need = food();
    need.set(0.8);
    expect(need.level).toBe("ok");
    expect(need.severity).toBe(0);
  });

  test("a first, harmless sign comes before harm, on both sides", () => {
    const need = food();
    need.set(0.4);
    expect(need.level).toBe("notice");
    expect(need.severity).toBe(0);
    need.set(1.1);
    expect(need.level).toBe("notice");
    expect(need.severity).toBe(0);
  });

  test("harm grows the further out it goes: too little and too much", () => {
    const need = food();
    need.set(0.15);
    expect(need.level).toBe("harm");
    expect(need.severity).toBeCloseTo(0.5);
    need.set(0);
    expect(need.severity).toBe(1);
    need.set(1.375);
    expect(need.severity).toBeCloseTo(0.5);
    need.set(5);
    expect(need.value).toBe(1.6);
    expect(need.severity).toBe(1);
  });

  test("refuses a band that doesn't make sense", () => {
    expect(() => new Need({ id: "rest", low: 0.8, high: 0.5 })).toThrow(RangeError);
  });
});

import { describe, expect, test } from "bun:test";
import { NAME_MAX, checkName } from "../../shared/nameFilter.ts";

describe("name filter", () => {
  test("ordinary pet and player names pass, tidied", () => {
    for (const name of ["Mochi", "Biscuit", "Mr Whiskers", "Zoë", "D'Artagnan", "Koda-2", "Pip"]) {
      expect(checkName(name)).toEqual({ ok: true, name });
    }
    expect(checkName("  Earl   Grey ")).toEqual({ ok: true, name: "Earl Grey" });
  });

  test("names that only contain a short rude word inside them still pass", () => {
    for (const name of ["Cassie", "Dickens", "Scunthorpe", "Shelly", "Titan", "Hello"]) {
      expect(checkName(name).ok).toBe(true);
    }
  });

  test("rude words are caught, even with swapped letters, spaces or repeats", () => {
    for (const name of ["shit", "Sh1t", "SHIIIT", "f u c k", "fuuuck", "B1tch", "ass", "a$$"]) {
      expect(checkName(name)).toEqual({ ok: false, reason: "not-allowed" });
    }
  });

  test("empty, too long and odd characters are refused", () => {
    expect(checkName("   ")).toEqual({ ok: false, reason: "empty" });
    expect(checkName("a".repeat(NAME_MAX + 1))).toEqual({ ok: false, reason: "too-long" });
    expect(checkName("<b>Rex</b>")).toEqual({ ok: false, reason: "characters" });
    expect(checkName("Rex 🐶")).toEqual({ ok: false, reason: "characters" });
  });

  test("names can't carry contact details", () => {
    for (const name of ["5551234567", "call 555 1234", "me@mail.com", "www.site"]) {
      expect(checkName(name)).toEqual({ ok: false, reason: "contact" });
    }
  });
});

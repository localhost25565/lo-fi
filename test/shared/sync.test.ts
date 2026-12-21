import { describe, expect, test } from "bun:test";
import { decideSync } from "../../shared/sync.ts";

const cloud = (version: number, time: number, tradeVersion = 0) => ({
  version,
  time,
  tradeVersion,
});

describe("cloud save sync", () => {
  test("no cloud save yet: send this game up", () => {
    expect(decideSync({ base: 0, syncedTime: 0, time: 50 }, cloud(0, 0))).toBe("upload");
  });

  test("the cloud hasn't moved: send changes up, or nothing to do", () => {
    expect(decideSync({ base: 3, syncedTime: 100, time: 160 }, cloud(3, 100))).toBe("upload");
    expect(decideSync({ base: 3, syncedTime: 100, time: 100 }, cloud(3, 100))).toBe("none");
  });

  test("the cloud moved on and nothing changed here: take the cloud's game", () => {
    expect(decideSync({ base: 3, syncedTime: 100, time: 100 }, cloud(5, 90))).toBe("download");
  });

  test("both changed: the game played longer wins, the cloud on a tie", () => {
    expect(decideSync({ base: 3, syncedTime: 100, time: 400 }, cloud(4, 300))).toBe("upload");
    expect(decideSync({ base: 3, syncedTime: 100, time: 200 }, cloud(4, 300))).toBe("download");
    expect(decideSync({ base: 3, syncedTime: 100, time: 300 }, cloud(4, 300))).toBe("download");
  });

  test("both changed but the cloud holds a trade this device hasn't seen: the cloud wins", () => {
    expect(decideSync({ base: 3, syncedTime: 100, time: 9000 }, cloud(5, 200, 4))).toBe("download");
    // A trade this device already matched doesn't count.
    expect(decideSync({ base: 3, syncedTime: 100, time: 9000 }, cloud(5, 200, 3))).toBe("upload");
  });

  test("the cloud is behind what this device saw: send this game up", () => {
    expect(decideSync({ base: 6, syncedTime: 100, time: 100 }, cloud(2, 50))).toBe("upload");
  });
});

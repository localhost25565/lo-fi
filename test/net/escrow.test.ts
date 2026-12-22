import { beforeEach, describe, expect, test } from "bun:test";
import { LOOK_PRESETS } from "../../src/content/character.ts";
import { toSave } from "../../src/save/codec.ts";
import { NetError } from "../../src/net/http.ts";
import { Online } from "../../src/net/online.ts";
import { createNewGame } from "../../src/sim/newGame.ts";
import type { CharacterLook } from "../../src/sim/player.ts";
import type { World } from "../../src/sim/world.ts";

/**
 * A trade on its way: the game kept on the device must never be one without
 * the goods unless the server has the trade (closing the tab mid-trade, or
 * the game saving itself, must not lose a pet), and the device must not note
 * the new cloud version before the game without the goods is saved (or a
 * stale copy with the pet could be sent up again).
 */

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
};

function device(): { base: number } {
  return JSON.parse(store.get("lo-fi:online") ?? "null") as { base: number };
}

type Pending = { resolve: (value: unknown) => void; reject: (error: unknown) => void };

function setup(): { world: World; online: Online; saves: string[][]; offers: Pending[] } {
  store.clear();
  store.set("lo-fi:online", JSON.stringify({ token: "t", base: 3, syncedTime: 0 }));
  const world = createNewGame({
    seed: 7,
    kind: "dog",
    name: "Tester",
    look: LOOK_PRESETS[0] as CharacterLook,
  });
  const saves: string[][] = [];
  const offers: Pending[] = [];
  const online = new Online("http://test", {
    world,
    save: async () => {
      // What the game would write to the device, and the cloud version noted then.
      const kept = online.heldSave ?? toSave(world);
      saves.push([...kept.pets.map((p) => p.id), `base:${device().base}`]);
    },
    replace: async () => {},
    notify: () => {},
  });
  online.http.request = (<T>(method: string, path: string): Promise<T> => {
    if (path === "/save/meta") {
      return Promise.resolve({ meta: { version: 3, time: world.time, tradeVersion: 0 } } as T);
    }
    if (method === "POST" && path === "/trades") {
      return new Promise<T>((resolve, reject) => {
        offers.push({ resolve: resolve as (value: unknown) => void, reject });
      });
    }
    return Promise.resolve({ trades: [] } as T);
  }) as Online["http"]["request"];
  store.set("lo-fi:online", JSON.stringify({ token: "t", base: 3, syncedTime: world.time }));
  return { world, online, saves, offers };
}

async function waitFor(check: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !check(); i++) await Promise.resolve();
  expect(check()).toBe(true);
}

describe("a trade on its way", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  test("while the server hasn't answered, the game kept on the device still has the pet", async () => {
    const { world, online, saves, offers } = ctx;
    const petId = world.habitats[0]!.animals[0]!.id;
    const result = online.offer(
      "friend",
      { pets: [petId], items: {}, coins: 0 },
      { pets: [], items: {}, coins: 0 },
    );
    await waitFor(() => offers.length === 1);
    expect(world.animal(petId)).toBeFalsy();
    // The tab is hidden or closed now: the game saves itself.
    expect(online.heldSave?.pets.some((p) => p.id === petId)).toBe(true);
    // The request never reached the server.
    offers[0]?.reject(new NetError("offline"));
    await result;
    expect(world.animal(petId)).toBeTruthy();
    expect(online.heldSave).toBeNull();
    expect(saves.every((kept) => kept.includes(petId))).toBe(true);
  });

  test("when the trade happens, the game without the pet is saved before the new version is noted", async () => {
    const { world, online, saves, offers } = ctx;
    const petId = world.habitats[0]!.animals[0]!.id;
    const result = online.offer(
      "friend",
      { pets: [petId], items: {}, coins: 0 },
      { pets: [], items: {}, coins: 0 },
    );
    await waitFor(() => offers.length === 1);
    offers[0]?.resolve({
      trade: { id: "x" },
      meta: { version: 4, time: world.time, tradeVersion: 4 },
    });
    expect((await result).ok).toBe(true);
    expect(online.heldSave).toBeNull();
    expect(saves[0]).toEqual([`base:3`]);
    expect(device().base).toBe(4);
  });
});

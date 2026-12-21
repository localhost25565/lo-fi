import { describe, expect, test } from "bun:test";
import { PRESETS } from "../../src/content/habitats/presets.ts";
import { HABITAT_SIZES } from "../../src/content/habitats/sizes.ts";
import { TANK_SIZES } from "../../src/content/habitats/tanks.ts";
import { ITEMS, itemData } from "../../src/content/items/index.ts";
import { SURFACES } from "../../src/content/surfaces/index.ts";
import { makeItem } from "../../src/sim/build/item.ts";
import { type Room, checkPlacement, snap } from "../../src/sim/build/placement.ts";
import { createHabitat } from "../../src/sim/habitats/factory.ts";
import { World, itemKey } from "../../src/sim/world.ts";
import { SEED, homeFor, petWorld } from "./helpers.ts";

const living: Room = { kind: "house", width: 6, depth: 5, radius: 0 };

describe("placement", () => {
  test("grid items snap to cells along the walls and to quarter turns", () => {
    const bed = itemData("catBed"); // 0.75 × 0.6
    const spot = snap(living, bed, 0.1, 0.1, 0.5);
    expect(spot.turn).toBe(0);
    // Its left edge sits on a grid line counted from the left wall.
    expect((spot.x - 0.375 + 3) / 0.25).toBeCloseTo(Math.round((spot.x - 0.375 + 3) / 0.25), 9);
    expect((spot.z - 0.3 + 2.5) / 0.25).toBeCloseTo(Math.round((spot.z - 0.3 + 2.5) / 0.25), 9);
    // Turned a quarter, its footprint turns too: it then fits where it's narrow.
    const turned = snap(living, bed, 0, 0, Math.PI / 2 + 0.2);
    expect(turned.turn).toBeCloseTo(Math.PI / 2, 9);
    // Wall items go flat on the back wall.
    expect(snap(living, itemData("window"), 1, 1, 0).z).toBeCloseTo(-2.5 + 0.05, 1);
  });

  test("items can't overlap, leave the room or go in the wrong home", () => {
    const post = makeItem("a", itemData("scratchingPost"), 0, 0);
    const check = (id: string, x: number, z: number) =>
      checkPlacement(living, [post], itemData(id), x, z, 0);
    expect(check("scratchingPost", 0.2, 0)).toEqual({ ok: false, reason: "overlap" });
    expect(check("scratchingPost", 1, 0)).toEqual({ ok: true });
    expect(check("scratchingPost", 2.9, 0)).toEqual({ ok: false, reason: "outside" });
    expect(check("dogHouse", 2, 0)).toEqual({ ok: false, reason: "wrong-home" });
    // A rug lies under furniture: different zones don't clash.
    expect(check("rug", 0, 0)).toEqual({ ok: true });
  });

  test("every preset's starting items fit, at its size and every bigger one", () => {
    for (const preset of Object.values(PRESETS)) {
      const sizes = preset.kind === "tank" ? TANK_SIZES : HABITAT_SIZES[preset.kind];
      const from = sizes.findIndex((size) => size.id === preset.size);
      expect(from).toBeGreaterThanOrEqual(0);
      for (const size of sizes.slice(from)) {
        const habitat = createHabitat("h", preset, size);
        const items = habitat.layout.items;
        expect(items.length).toBe(preset.items.length);
        for (const item of items) {
          const result = checkPlacement(
            habitat.room,
            items,
            item.data,
            item.x,
            item.z,
            item.turn,
            item,
          );
          expect({ preset: preset.id, size: size.id, item: item.data.id, result }).toEqual({
            preset: preset.id,
            size: size.id,
            item: item.data.id,
            result: { ok: true },
          });
        }
      }
    }
  });

  test("item data is consistent: sizes, prices and the habitats each suits", () => {
    for (const data of Object.values(ITEMS)) {
      expect(data.price).toBeGreaterThan(0);
      expect(data.habitats.length).toBeGreaterThan(0);
      expect(Math.min(data.size.w, data.size.d, data.size.h)).toBeGreaterThan(0);
      expect(data.about.length).toBeGreaterThan(10);
      if (data.zone === "perch" || data.zone === "hang") expect(data.mountAt).toBeDefined();
    }
    for (const surface of Object.values(SURFACES)) expect(surface.price).toBeGreaterThanOrEqual(0);
  });
});

describe("building", () => {
  test("bought items are placed, moved, turned and stored again", () => {
    const { world, habitat } = petWorld(["persian"]);
    world.wallet.earn(100);
    expect(world.placeItem(habitat.id, "scratchingPost", 2, 1)).toEqual({
      ok: false,
      reason: "none-left",
    });
    expect(world.buyItem("scratchingPost").ok).toBe(true);
    expect(world.inventory.count(itemKey("scratchingPost"))).toBe(1);
    const placed = world.placeItem(habitat.id, "scratchingPost", 2, 1.5);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const item = placed.value;
    expect(world.inventory.count(itemKey("scratchingPost"))).toBe(0);
    expect(habitat.layout.find(item.id)).toBe(item);
    const version = habitat.layout.version;
    expect(world.moveItem(habitat.id, item.id, -2, 1.5, Math.PI / 2).ok).toBe(true);
    expect(item.x).toBeLessThan(0);
    expect(habitat.layout.version).toBeGreaterThan(version);
    // Not on top of something else.
    const bed = habitat.layout.items.find((i) => i.data.id === "catBed")!;
    expect(world.moveItem(habitat.id, item.id, bed.x, bed.z, 0)).toEqual({
      ok: false,
      reason: "overlap",
    });
    expect(world.storeItem(habitat.id, item.id).ok).toBe(true);
    expect(habitat.layout.find(item.id)).toBeUndefined();
    expect(world.inventory.count(itemKey("scratchingPost"))).toBe(1);
  });

  test("surfaces are bought once and used in any home of their kind", () => {
    const world = new World(SEED);
    const room = world.addHabitat(homeFor(world, "persian"));
    world.wallet.earn(100);
    expect(room.surface("wall").id).toBe("creamWallpaper");
    expect(world.setSurface(room.id, "sageWallpaper")).toEqual({ ok: false, reason: "none-left" });
    expect(world.buySurface("sageWallpaper").ok).toBe(true);
    expect(world.buySurface("sageWallpaper")).toEqual({ ok: false, reason: "has-gear" });
    expect(world.setSurface(room.id, "sageWallpaper").ok).toBe(true);
    expect(room.surface("wall").id).toBe("sageWallpaper");
    expect(world.setSurface(room.id, "gravel")).toEqual({ ok: false, reason: "wrong-home" });
    // The default is free, and saves as nothing.
    expect(world.setSurface(room.id, "creamWallpaper").ok).toBe(true);
    expect(room.toJSON().surfaces).toBeUndefined();
  });

  test("item ids stay unique in a habitat, after saving and loading too", () => {
    const { world, habitat } = petWorld(["persian"]);
    world.wallet.earn(100);
    world.buyItem("catBall");
    world.buyItem("catBall");
    world.placeItem(habitat.id, "catBall", 1, 1);
    const reloaded = World.fromJSON(JSON.parse(JSON.stringify(world.toJSON())));
    const again = reloaded.habitat(habitat.id)!;
    const placed = reloaded.placeItem(habitat.id, "catBall", -1, 1);
    expect(placed.ok).toBe(true);
    const ids = again.layout.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

import { describe, expect, test } from "bun:test";
import v1Save from "./fixtures/v1.json" with { type: "json" };
import { decode, encode, fromSave, toSave } from "../../src/save/codec.ts";
import { SAVE_VERSION } from "../../src/save/format.ts";
import { MIGRATIONS, type Migration, SaveError, migrate } from "../../src/save/migrate.ts";
import { DEFAULT_SETTINGS, parseSettings, stringifySettings } from "../../src/save/settings.ts";
import { defaultPetLook } from "../../src/sim/entities/petLook.ts";
import { createSandbox } from "../../src/sim/sandbox.ts";
import type { Tank } from "../../src/sim/habitats/tank.ts";
import type { World } from "../../src/sim/world.ts";
import { careForAll, run, stock } from "../sim/helpers.ts";

/** A game a little way in: time passed, coins earned and spent, food on the floor, a baby. */
function playedGame(): World {
  const world = stock(createSandbox());
  world.wallet.earn(500);
  run(world, 400, () => careForAll(world));
  const cage = world.habitats.find((h) => h.kind === "cage")!;
  world.buyUpgrade(cage.id);
  world.buyPet("budgie", cage.id, "Sunny", "male");
  const room = world.habitats.find((h) => h.kind === "house")!;
  world.feed(room.id, 0.5, 0.5);
  world.buyItem("medicine");
  // Building: a toy placed, a ball rolling, a new wallpaper.
  world.buyItem("scratchingPost");
  world.placeItem(room.id, "scratchingPost", 2.4, 1.9);
  world.buySurface("sageWallpaper");
  world.setSurface(room.id, "sageWallpaper");
  const ball = room.layout.items.find((i) => i.data.id === "catBall")!;
  world.pushItem(room.id, ball.id, 1, 0.5);
  world.step(1 / 60);
  return world;
}

describe("saving and loading", () => {
  test("a save round-trips exactly", async () => {
    const world = playedGame();
    const save = toSave(world);
    expect(save.v).toBe(SAVE_VERSION);
    const bytes = await encode(save);
    const loaded = fromSave(await decode(bytes));
    expect(toSave(loaded)).toEqual(save);
    expect(loaded.time).toBe(world.time);
    expect(loaded.wallet.coins).toBe(world.wallet.coins);
    expect(loaded.progress.xp).toBe(world.progress.xp);
    expect(loaded.inventory.toJSON()).toEqual(world.inventory.toJSON());
    expect(loaded.habitats.map((h) => [h.id, h.name, h.size, h.cell])).toEqual(
      world.habitats.map((h) => [h.id, h.name, h.size, h.cell]),
    );
    const pets = (w: World) =>
      w.habitats.flatMap((h) => h.animals.map((a) => [a.id, a.name, a.sex, a.age, a.health, h.id]));
    expect(pets(loaded)).toEqual(pets(world));
  });

  test("a loaded game plays on the same as the one it was saved from", () => {
    const world = playedGame();
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(world))));
    // The game decides from its seeded random: the same state gives the same future.
    run(world, 120);
    run(loaded, 120);
    expect(loaded.wallet.coins).toBe(world.wallet.coins);
    expect(loaded.time).toBe(world.time);
    for (const habitat of world.habitats) {
      expect(loaded.habitat(habitat.id)?.dirt).toBeCloseTo(habitat.dirt, 6);
    }
  });

  test("the save is compact and normalized: content by id, pets stored once, defaults left out", () => {
    const save = toSave(playedGame());
    const text = JSON.stringify(save);
    // No breed or layout data, only ids.
    expect(text).not.toContain("careGuide");
    expect(text).not.toContain("mealsPerDay");
    expect(text).not.toContain("decor");
    // Each pet once, pointing at its habitat; habitats don't list pets.
    const ids = save.pets.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const pet of save.pets) expect(save.habitats.some((h) => h.id === pet.habitat)).toBe(true);
    for (const habitat of save.habitats) expect("animals" in habitat).toBe(false);
    // Defaults left out: females have no `sex`, full health has no `health`.
    for (const pet of save.pets) {
      expect(pet.sex).not.toBe("female");
      expect(pet.health).not.toBe(1);
    }
  });

  test("a pet's own look comes back; pets that never changed store none", () => {
    const world = createSandbox();
    const [dog, other] = world.habitats.find((h) => h.kind === "yard")!.animals;
    const collar = { style: "tag", color: "clothRed" };
    world.setPetLook(dog!.id, { ...dog!.look, collar });
    const save = toSave(world);
    expect(save.pets.filter((p) => p.look).map((p) => p.id)).toEqual([dog!.id]);
    const loaded = fromSave(JSON.parse(JSON.stringify(save)));
    expect(loaded.animal(dog!.id)!.look).toEqual(dog!.look);
    expect(loaded.animal(other!.id)!.look).toEqual(defaultPetLook(other!.breed.id));
  });

  test("the stored save is gzipped", async () => {
    const save = toSave(playedGame());
    const bytes = await encode(save);
    expect(bytes[0]).toBe(0x1f);
    expect(bytes[1]).toBe(0x8b);
    expect(bytes.length).toBeLessThan(JSON.stringify(save).length);
  });
});

describe("save versions", () => {
  test("old saves are migrated step by step, in order", () => {
    const steps: Record<number, Migration> = {
      1: (s) => ({ ...s, v: 2, coins: (s.coins as number) * 10 }),
      2: (s) => ({ ...s, v: 3, wallet: { coins: s.coins }, coins: undefined }),
    };
    expect(migrate({ v: 1, coins: 5 }, steps, 3)).toEqual({
      v: 3,
      wallet: { coins: 50 },
      coins: undefined,
    });
    expect(migrate({ v: 2, coins: 5 }, steps, 3)).toEqual({
      v: 3,
      wallet: { coins: 5 },
      coins: undefined,
    });
  });

  test("a version 1 save (before first launch) loads with every pet, and asks for a name", () => {
    const old = JSON.parse(JSON.stringify(v1Save));
    const loaded = fromSave(old);
    expect(loaded.habitats).toHaveLength(old.habitats.length);
    const pets = loaded.habitats.flatMap((h) => h.animals.map((a) => [a.id, a.name, h.id]));
    expect(pets).toEqual(
      old.pets.map((p: { id: string; name: string; habitat: string }) => [p.id, p.name, p.habitat]),
    );
    expect(loaded.wallet.coins).toBe(old.coins);
    expect(loaded.time).toBe(old.time);
    // Saved before pets had looks of their own: each looks as its breed does.
    for (const pet of loaded.habitats.flatMap((h) => h.animals))
      expect(pet.look).toEqual(defaultPetLook(pet.breed.id));
    // No name yet: the game asks for one (and a look), then shows the tour.
    expect(loaded.player.name).toBe("");
    expect(loaded.player.tourStep).toBe("look");
    const saved = toSave(loaded);
    expect(saved.v).toBe(SAVE_VERSION);
    expect(saved.player).toBeUndefined();
    loaded.player.setName("Robin");
    expect(fromSave(toSave(loaded)).player.name).toBe("Robin");
  });

  test("a version 2 save gets each home's starting items, and a tank's gear becomes placed items", () => {
    const v2 = MIGRATIONS[1]!(JSON.parse(JSON.stringify(v1Save)));
    const loaded = fromSave(v2);
    const bowl = loaded.habitat("h4") as Tank;
    const big = loaded.habitat("h5") as Tank;
    expect(bowl.gear).toEqual({ heater: true, filter: true });
    expect(big.gear).toEqual({ heater: false, filter: true });
    expect(bowl.layout.items.map((i) => i.data.id).sort()).toEqual(
      [...bowl.preset.items.map((i) => i.item), "heater", "filter"].sort(),
    );
    for (const habitat of loaded.habitats) {
      expect(habitat.layout.items.length).toBeGreaterThanOrEqual(habitat.preset.items.length);
    }
    // Saved again, the old flags are gone.
    const saved = toSave(loaded);
    expect(saved.habitats.some((h) => "heater" in h || "filter" in h)).toBe(false);
    expect(bowl.waterQuality).toBe(1);
  });

  test("a save already at this version loads as it is", () => {
    const save = toSave(playedGame());
    expect(migrate(save)).toBe(save as unknown as ReturnType<typeof migrate>);
  });

  test("broken, unknown and newer saves are refused, never guessed at", () => {
    expect(() => migrate(null)).toThrow(SaveError);
    expect(() => migrate({ coins: 1 })).toThrow(SaveError);
    expect(() => migrate({ v: SAVE_VERSION + 1 })).toThrow(SaveError);
    expect(() => fromSave({ v: 1, random: 1 })).toThrow(SaveError);
    // A missing step stops the load instead of skipping a version.
    expect(() => migrate({ v: 1 }, {}, 3)).toThrow(SaveError);
    // A step that skips a version is caught.
    expect(() => migrate({ v: 1 }, { 1: (s) => ({ ...s, v: 3 }) }, 3)).toThrow(SaveError);
  });
});

describe("settings", () => {
  test("are saved apart from the game, and round-trip", () => {
    const settings = {
      graphics: "high" as const,
      music: 0,
      effects: 0.3,
      reduceMotion: true,
      text: "larger" as const,
      stick: "right" as const,
    };
    expect(parseSettings(stringifySettings(settings))).toEqual(settings);
    expect(parseSettings(stringifySettings(DEFAULT_SETTINGS))).toEqual(DEFAULT_SETTINGS);
  });

  test("anything unreadable falls back to the defaults", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("{not json")).toEqual(DEFAULT_SETTINGS);
    expect(
      parseSettings('{"v":1,"graphics":"ultra","sound":"yes","music":"loud","text":"huge"}'),
    ).toEqual(DEFAULT_SETTINGS);
  });

  test("graphics saved as Medium, from before there were two levels, becomes Low", () => {
    expect(parseSettings('{"v":1,"graphics":"medium"}').graphics).toBe("low");
    expect(parseSettings('{"v":1,"graphics":"low"}').graphics).toBe("low");
    expect(parseSettings('{"v":1,"graphics":"high"}').graphics).toBe("high");
  });

  test("sound switched off before separate volumes stays off", () => {
    const settings = parseSettings('{"v":1,"sound":false}');
    expect(settings.music).toBe(0);
    expect(settings.effects).toBe(0);
    // Volumes are kept between 0 and 1, in tenths.
    expect(parseSettings('{"v":1,"music":1.7,"effects":0.33}')).toMatchObject({
      music: 1,
      effects: 0.3,
    });
  });
});

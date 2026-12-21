import { describe, expect, test } from "bun:test";
import { LOOK_PRESETS } from "../../src/content/character.ts";
import { TOUR_STEPS, tipFor } from "../../src/sim/onboarding.ts";
import { type CharacterLook, Player, copyLook } from "../../src/sim/player.ts";

/** A player as saved and loaded again. */
const reload = (player: Player) => Player.fromJSON(JSON.parse(JSON.stringify(player.toJSON())));

describe("the player", () => {
  test("names go through the name filter; a refused name changes nothing", () => {
    const player = new Player();
    expect(player.setName("  Sky  Walker ")).toEqual({ ok: true, name: "Sky Walker" });
    expect(player.name).toBe("Sky Walker");
    expect(player.setName("sh1t").ok).toBe(false);
    expect(player.setName("call 5551234").ok).toBe(false);
    expect(player.name).toBe("Sky Walker");
  });

  test("a look keeps only known parts and colors", () => {
    const player = new Player();
    const look = copyLook(LOOK_PRESETS[1] as CharacterLook);
    look.hair = { style: "mohawk", color: "hairBlonde" };
    look.top = { style: "hoodie", color: "neonPink" };
    player.look = look;
    const base = LOOK_PRESETS[0] as CharacterLook;
    expect(player.look.hair).toEqual({ style: base.hair.style, color: "hairBlonde" });
    expect(player.look.top).toEqual({ style: "hoodie", color: base.top.color });
    expect(player.look.skin).toEqual(look.skin);
  });

  test("saves compactly and loads back the same", () => {
    expect(new Player().toJSON()).toEqual({});
    const player = new Player();
    player.setName("Robin");
    player.look = LOOK_PRESETS[1] as CharacterLook;
    player.finishTourStep("look");
    player.tip("hunger");
    const json = player.toJSON();
    // Only slots that differ from the default look are stored.
    expect(Object.keys(json.look ?? {}).sort()).toEqual(["bottoms", "hair", "skin", "top"]);
    const loaded = reload(player);
    expect(loaded.name).toBe("Robin");
    expect(loaded.look).toEqual(LOOK_PRESETS[1] as CharacterLook);
    expect(loaded.tourStep).toBe("feed");
    expect(loaded.tip("hunger")).toBe(false);
    // A broken or since-refused stored value falls back instead of breaking the load.
    const odd = Player.fromJSON({ name: "fuuuck", look: { hair: "nope" }, seen: [] });
    expect(odd.name).toBe("");
    expect(odd.look).toEqual(LOOK_PRESETS[0] as CharacterLook);
  });
});

describe("onboarding", () => {
  test("the tour goes step by step, resumes after a reload, and never comes back once done", () => {
    let player = new Player();
    for (const step of TOUR_STEPS) {
      expect(player.tourStep).toBe(step);
      player.finishTourStep(step);
      player = reload(player);
    }
    expect(player.tourStep).toBeNull();
    // Done: the steps themselves aren't kept, just that the tour is done.
    expect(player.toJSON().seen).toEqual(["tour"]);
  });

  test("skipping ends the tour; replaying from settings starts it again but keeps tips seen", () => {
    const player = new Player();
    player.finishTourStep("look");
    player.tip("allowance");
    player.skipTour();
    expect(reload(player).tourStep).toBeNull();
    player.replayTour();
    expect(player.tourStep).toBe("look");
    expect(player.tip("allowance")).toBe(false);
  });

  test("each tip shows once, the first time its news happens", () => {
    const player = new Player();
    const hungry = {
      type: "sign",
      habitatId: "h1",
      animalId: "p1",
      name: "Mochi",
      need: "food",
      low: true,
      level: 1,
    } as const;
    const full = { ...hungry, low: false, level: 2 };
    expect(tipFor(full)).toBeNull();
    expect(tipFor(hungry)).toBe("hunger");
    expect(tipFor({ type: "level", level: 5, newHabitat: false })).toBeNull();
    expect(tipFor({ type: "level", level: 10, newHabitat: true })).toBe("unlock");
    expect(player.tip("hunger")).toBe(true);
    expect(player.tip("hunger")).toBe(false);
    expect(reload(player).tip("hunger")).toBe(false);
    expect(player.tip("unlock")).toBe(true);
  });
});

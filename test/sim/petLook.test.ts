import { describe, expect, test } from "bun:test";
import { BREEDS, PET_OPTIONS } from "../../src/content/animals/index.ts";
import {
  type PetLook,
  cleanPetLook,
  defaultPetLook,
  petInks,
  petLookFromJSON,
  petLookToJSON,
  petSlots,
  samePetLook,
  varietyLook,
} from "../../src/sim/entities/petLook.ts";
import { checkTradePet } from "../../src/sim/trade.ts";
import { petWorld, run } from "./helpers.ts";

const BREED_IDS = Object.keys(BREEDS);

/** The last style and color of every slot: as far from the breed's own look as its options go. */
function changedLook(breedId: string): PetLook {
  return Object.fromEntries(
    petSlots(breedId).map(([slot, spec]) => [
      slot,
      { style: spec.styles.at(-1)!.id, color: spec.colors.at(-1)!.id },
    ]),
  );
}

describe("a pet's look", () => {
  test("starts as its breed's own, wearing nothing", () => {
    for (const id of BREED_IDS) {
      const look = defaultPetLook(id);
      for (const [slot, spec] of petSlots(id)) {
        const part = look[slot]!;
        expect(spec.styles.some((style) => style.id === part.style)).toBe(true);
        expect(spec.colors.some((color) => color.id === part.color)).toBe(true);
        if (spec.worn) expect(part.style).toBe("none");
      }
    }
  });

  test("keeps only what its breed can have", () => {
    const own = defaultPetLook("husky");
    const look = cleanPetLook("husky", {
      coat: { style: "plain", color: "neonPink" },
      blaze: { style: "zigzag", color: "furWhite" },
      collar: { style: "tag", color: "clothRed" },
      fins: { style: "plain", color: "furWhite" },
    });
    expect(look.coat).toEqual(own.coat!);
    expect(look.blaze?.style).toBe(own.blaze!.style);
    expect(look.collar).toEqual({ style: "tag", color: "clothRed" });
    expect(look.fins).toBeUndefined();
  });

  test("fish and birds have nothing to wear", () => {
    for (const id of BREED_IDS) {
      const wears = petSlots(id).some(([, spec]) => spec.worn);
      expect(wears).toBe(BREEDS[id]!.kind === "dog" || BREEDS[id]!.kind === "cat");
    }
  });

  test("a variety changes the pet itself, not what it wears", () => {
    for (const id of ["goldenRetriever", "persian"]) {
      const collar = { style: "plain", color: "clothNavy" };
      const dressed = cleanPetLook(id, { ...defaultPetLook(id), collar });
      for (const variety of PET_OPTIONS[id]!.varieties) {
        const look = varietyLook(id, variety, dressed);
        expect(look.collar).toEqual(collar);
        expect(cleanPetLook(id, look)).toEqual(look);
      }
    }
  });

  test("each breed's first variety is how it comes", () => {
    for (const id of BREED_IDS) {
      const own = defaultPetLook(id);
      expect(samePetLook(varietyLook(id, PET_OPTIONS[id]!.varieties[0]!, own), own)).toBe(true);
    }
  });

  test("a marking it goes without has no color to paint", () => {
    const look = defaultPetLook("britishShorthair");
    expect(petInks("britishShorthair", look).collar).toBeUndefined();
    const worn = cleanPetLook("britishShorthair", {
      ...look,
      collar: { style: "bell", color: "clothRed" },
    });
    expect(petInks("britishShorthair", worn).collar).toBe("clothRed");
  });
});

describe("saving a look", () => {
  test("stores only what was changed, as ids", () => {
    for (const id of BREED_IDS) expect(petLookToJSON(id, defaultPetLook(id))).toBeUndefined();
    const look = cleanPetLook("husky", {
      ...defaultPetLook("husky"),
      collar: { style: "bone", color: "clothSky" },
    });
    expect(petLookToJSON("husky", look)).toEqual({ collar: "bone/clothSky" });
  });

  test("every breed's options come back as they were", () => {
    for (const id of BREED_IDS) {
      const look = changedLook(id);
      const json = JSON.parse(JSON.stringify(petLookToJSON(id, look)));
      expect(samePetLook(petLookFromJSON(id, json), look)).toBe(true);
    }
  });

  test("anything unreadable falls back to the breed's own", () => {
    const own = defaultPetLook("budgie");
    for (const json of [null, "blue", 3, [], { coat: 5 }, { coat: "" }, { collar: "tag/clothRed" }])
      expect(petLookFromJSON("budgie", json)).toEqual(own);
  });
});

describe("changing a pet's look", () => {
  test("changes that pet only", () => {
    const { world, pets } = petWorld(["husky", "husky"]);
    const [first, second] = pets;
    expect(world.setPetLook(first!.id, changedLook("husky")).ok).toBe(true);
    expect(samePetLook(first!.look, changedLook("husky"))).toBe(true);
    expect(second!.look).toEqual(defaultPetLook("husky"));
    expect(world.setPetLook("nobody", {})).toEqual({ ok: false, reason: "unknown" });
  });

  test("never changes how a pet feels or fares", () => {
    const plain = petWorld(["persian"]);
    const dressed = petWorld(["persian"]);
    dressed.world.setPetLook(dressed.pets[0]!.id, changedLook("persian"));
    run(plain.world, 300);
    run(dressed.world, 300);
    const { look, ...pet } = dressed.pets[0]!.toJSON();
    expect(look).toBeDefined();
    expect(pet).toEqual(plain.pets[0]!.toJSON());
  });

  test("goes along to a new owner, checked on the way", () => {
    const { pets } = petWorld(["goldenRetriever"]);
    const pet = pets[0]!;
    pet.look = changedLook("goldenRetriever");
    const sent = pet.toJSON();
    const kept = checkTradePet(sent);
    expect(kept.ok && kept.pet.look).toEqual(sent.look!);
    const forged = checkTradePet({ ...sent, look: { collar: "crown/<b>", hat: "top/red" } });
    expect(forged.ok && forged.pet.look).toBeUndefined();
  });
});

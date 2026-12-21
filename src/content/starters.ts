import type { Kind } from "../sim/entities/breed.ts";
import type { TankGear } from "../sim/habitats/tank.ts";

/**
 * What a new game starts with, by the kind of pet the player picked: one of
 * these is chosen with the seeded random (a random starting breed of that
 * kind), and comes with the habitat it needs. Fish homes differ by breed: a
 * betta lives well in a heated, filtered 5 gal bowl; a goldfish needs a big
 * filtered tank.
 */
export type Starter = {
  breed: string;
  /** Habitat layout (content/habitats/presets.ts) and size ids. */
  preset: string;
  size: string;
  gear?: TankGear;
};

export const STARTERS: Readonly<Record<Kind, readonly Starter[]>> = {
  cat: [
    { breed: "persian", preset: "livingRoom", size: "room30" },
    { breed: "britishShorthair", preset: "livingRoom", size: "room30" },
  ],
  dog: [
    { breed: "goldenRetriever", preset: "backyard", size: "yard90" },
    { breed: "husky", preset: "backyard", size: "yard90" },
  ],
  bird: [
    { breed: "budgie", preset: "aviary", size: "cage1" },
    { breed: "cockatiel", preset: "aviary", size: "cage1" },
  ],
  fish: [
    {
      breed: "betta",
      preset: "bettaBowl",
      size: "bowl5",
      gear: { heater: true, filter: true },
    },
    {
      breed: "goldfish",
      preset: "goldfishTank",
      size: "tank125",
      gear: { heater: false, filter: true },
    },
  ],
};

/** The kinds a player can pick at first launch, in the order shown. */
export const STARTER_KINDS: readonly Kind[] = ["cat", "dog", "bird", "fish"];

/** Names a first pet starts with (picked with the seeded random); the player can rename it in Pets. */
export const STARTER_NAMES: Readonly<Record<Kind, readonly string[]>> = {
  cat: ["Mochi", "Earl", "Luna", "Biscuit", "Clover", "Pudding"],
  dog: ["Koda", "Maple", "Scout", "Honey", "Rocket", "Juniper"],
  bird: ["Kiwi", "Pip", "Sunny", "Pebble", "Basil", "Tweed"],
  fish: ["Ember", "Nugget", "Bubbles", "Coral", "Finn", "Sunset"],
};

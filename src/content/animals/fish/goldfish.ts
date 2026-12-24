import type { FishLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { type PetOptions, named, region } from "../options.ts";

export const goldfish: Breed = {
  id: "goldfish",
  name: CONTENT_TEXT.breeds.goldfish.name,
  fullName: CONTENT_TEXT.breeds.goldfish.fullName,
  kind: "fish",
  moves: "swims",
  length: 0.15,
  speed: { walk: 0.07, run: 0.25 },
  food: { name: CONTENT_TEXT.breeds.goldfish.food.name, mealsPerDay: 1 },
  mess: 1.2,
  space: { unit: "gal", min: 40, comfortable: 75 },
  needsFeatures: ["water"],
  traits: {
    aquatic: { minTemp: 16, maxTemp: 24 },
    cover: { days: 3 },
  },
  price: 15,
  growth: { adultAge: 4, birthSize: 0.2 },
  breeding: { litter: [1, 3], chancePerDay: 0.4, restDays: 4 },
  care: CONTENT_TEXT.breeds.goldfish.care,
};

export const goldfishLook: FishLook = {
  model: "fish",
  body: { length: 0.1, height: 0.054, width: 0.032 },
  tail: { length: 0.045, height: 0.05, fork: 0.7, flow: 0.1 },
  dorsal: { length: 0.04, height: 0.022, start: 0.35 },
  anal: { length: 0.012, height: 0.014, start: 0.74 },
  pectoral: 0.014,
  colors: {
    back: "goldfishOrange",
    belly: "goldfishBelly",
    fin: "goldfishGold",
    finEdge: "goldfishBelly",
    blush: 0.2,
  },
};

const T = CONTENT_TEXT.pets;
const COLORS = named(
  "goldfishOrange",
  "goldfishRed",
  "goldfishGold",
  "goldfishYellow",
  "goldfishWhite",
  "goldfishBronze",
);

export const goldfishOptions: PetOptions = {
  slots: {
    coat: region(T.slots.body, "colors", ["back"], COLORS),
    belly: region(T.slots.belly, "colors", ["belly"], [...named("goldfishBelly"), ...COLORS]),
    fins: region(T.slots.fins, "colors", ["fin"], COLORS),
    finEdges: region(
      T.slots.finEdges,
      "colors",
      ["finEdge"],
      [...named("goldfishBelly"), ...COLORS],
    ),
  },
  varieties: [
    {
      name: T.varieties.orange,
      look: {
        coat: "goldfishOrange",
        belly: "goldfishBelly",
        fins: "goldfishGold",
        finEdges: "goldfishBelly",
      },
    },
    {
      name: T.varieties.sarasa,
      look: {
        coat: "goldfishRed",
        belly: "goldfishWhite",
        fins: "goldfishWhite",
        finEdges: "goldfishWhite",
      },
    },
    {
      name: T.varieties.white,
      look: {
        coat: "goldfishWhite",
        belly: "goldfishWhite",
        fins: "goldfishWhite",
        finEdges: "goldfishWhite",
      },
    },
    {
      name: T.varieties.yellow,
      look: {
        coat: "goldfishYellow",
        belly: "goldfishBelly",
        fins: "goldfishYellow",
        finEdges: "goldfishBelly",
      },
    },
    // The color of their wild relatives, and of most young goldfish.
    {
      name: T.varieties.bronze,
      look: {
        coat: "goldfishBronze",
        belly: "goldfishYellow",
        fins: "goldfishBronze",
        finEdges: "goldfishGold",
      },
    },
  ],
};

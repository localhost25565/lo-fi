import type { FishLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";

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
  body: { length: 0.11, height: 0.044, width: 0.026 },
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
    bands: 0.06,
    iris: "irisDark",
  },
};

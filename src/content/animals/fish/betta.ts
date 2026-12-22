import type { FishLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";

export const betta: Breed = {
  id: "betta",
  name: CONTENT_TEXT.breeds.betta.name,
  fullName: CONTENT_TEXT.breeds.betta.fullName,
  kind: "fish",
  moves: "swims",
  length: 0.07,
  speed: { walk: 0.035, run: 0.1 },
  food: { name: CONTENT_TEXT.breeds.betta.food.name, mealsPerDay: 1 },
  mess: 0.4,
  space: { unit: "gal", min: 5, comfortable: 5 },
  needsFeatures: ["water"],
  traits: {
    aquatic: { minTemp: 24, maxTemp: 28 },
    cover: { days: 2 },
  },
  price: 20,
  growth: { adultAge: 3, birthSize: 0.25 },
  breeding: { litter: [1, 3], chancePerDay: 0.4, restDays: 4 },
  care: CONTENT_TEXT.breeds.betta.care,
};

export const bettaLook: FishLook = {
  model: "fish",
  body: { length: 0.05, height: 0.019, width: 0.0105 },
  tail: { length: 0.036, height: 0.034, fork: 0, flow: 1 },
  dorsal: { length: 0.018, height: 0.011, start: 0.47 },
  anal: { length: 0.03, height: 0.013, start: 0.3 },
  pectoral: 0.008,
  colors: {
    back: "bettaPearl",
    belly: "bettaPearl",
    fin: "bettaRed",
    finEdge: "bettaPale",
    blush: 0.8,
    bands: 0,
    iris: "irisDark",
  },
};

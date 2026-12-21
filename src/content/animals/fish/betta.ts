import type { FishLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";

export const betta: Breed = {
  id: "betta",
  name: "Betta",
  fullName: "Betta splendens",
  kind: "fish",
  moves: "swims",
  length: 0.07,
  speed: { walk: 0.035, run: 0.1 },
  food: { name: "betta pellets", mealsPerDay: 1 },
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
  care: [
    "Needs a heated, filtered tank (not an unheated bowl) of 5 gallons or more.",
    "Waste turns into ammonia: a filter and a partial water change (about 25%) every week keep the water safe.",
    "Likes gentle water flow, plants to hide in, and must reach the surface to breathe air.",
    "Males can't share a tank with other males.",
    "A pinch of food a day is plenty: leftovers foul the water.",
  ],
};

export const bettaLook: FishLook = {
  model: "fish",
  body: { length: 0.05, height: 0.016, width: 0.009 },
  tail: { length: 0.042, height: 0.05, fork: 0, flow: 1 },
  dorsal: { length: 0.022, height: 0.024, start: 0.42 },
  anal: { length: 0.034, height: 0.024, start: 0.28 },
  pectoral: 0.008,
  colors: {
    back: "bettaPearl",
    belly: "bettaPearl",
    fin: "bettaRed",
    finEdge: "bettaDeep",
    blush: 0.8,
    bands: 0,
    iris: "irisDark",
  },
};

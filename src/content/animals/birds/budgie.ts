import type { BirdLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";

export const budgie: Breed = {
  id: "budgie",
  name: CONTENT_TEXT.breeds.budgie.name,
  fullName: CONTENT_TEXT.breeds.budgie.fullName,
  kind: "bird",
  moves: "flies",
  length: 0.18,
  speed: { walk: 0.35, run: 0.9 },
  food: { name: CONTENT_TEXT.breeds.budgie.food.name, mealsPerDay: 2 },
  mess: 0.15,
  space: { unit: "m²", min: 0.25, comfortable: 0.4 },
  needsFeatures: ["perches"],
  traits: {
    company: { with: "bird" },
    enrichment: { days: 1.5 },
    outings: { days: 1 },
  },
  price: 40,
  growth: { adultAge: 3, birthSize: 0.5 },
  breeding: { litter: [1, 3], chancePerDay: 0.4, restDays: 4 },
  care: CONTENT_TEXT.breeds.budgie.care,
};

export const budgieLook: BirdLook = {
  model: "bird",
  body: { length: 0.08, radius: 0.023 },
  head: { radius: 0.0175 },
  beak: { size: 0.011, color: "beakHorn", cere: "cereBlue" },
  tail: { length: 0.095, width: 0.016 },
  wing: { length: 0.07 },
  colors: {
    back: "budgieGreen",
    belly: "budgieLight",
    head: "budgieYellow",
    nape: "budgieBar",
    wing: "budgieYellow",
    wingMark: "budgieBar",
    wingMarkStyle: "bars",
    cheek: "budgieCheek",
    cheekSize: 0.35,
    tail: "budgieCheek",
    legs: "birdLegs",
    iris: "irisDark",
  },
};

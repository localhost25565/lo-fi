import type { BirdLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";

export const budgie: Breed = {
  id: "budgie",
  name: "Budgie",
  fullName: "Budgerigar",
  kind: "bird",
  moves: "flies",
  length: 0.18,
  speed: { walk: 0.35, run: 0.9 },
  food: { name: "seed, pellets and fresh greens", mealsPerDay: 2 },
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
  care: [
    "A flock bird: happiest in pairs, or with lots of daily attention.",
    "Needs time out of the cage every day, in a safe room.",
    "Needs a varied diet, not seeds only.",
    "Likes toys to chew and climb, and swings.",
  ],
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

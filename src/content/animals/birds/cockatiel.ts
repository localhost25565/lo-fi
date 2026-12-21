import type { BirdLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";

export const cockatiel: Breed = {
  id: "cockatiel",
  name: "Cockatiel",
  kind: "bird",
  moves: "flies",
  length: 0.3,
  speed: { walk: 0.35, run: 1 },
  food: { name: "pellets, seed and fresh greens", mealsPerDay: 2 },
  mess: 0.15,
  space: { unit: "m²", min: 0.4, comfortable: 0.6 },
  needsFeatures: ["perches"],
  traits: {
    company: { with: "bird" },
    enrichment: { days: 2 },
    outings: { days: 1 },
    nightFrights: true,
  },
  price: 70,
  growth: { adultAge: 4, birthSize: 0.5 },
  breeding: { litter: [1, 2], chancePerDay: 0.4, restDays: 4 },
  care: [
    "Social: needs company and time out of the cage every day.",
    "Can panic in the dark (“night frights”), so a dim light at night helps.",
    "Likes toys to chew, and a swing.",
    "Lives many years: 15 to 20 or more.",
  ],
};

export const cockatielLook: BirdLook = {
  model: "bird",
  body: { length: 0.12, radius: 0.034 },
  head: { radius: 0.025 },
  beak: { size: 0.015, color: "beakGrey" },
  crest: { length: 0.06, color: "cockatielYellow" },
  tail: { length: 0.15, width: 0.026 },
  wing: { length: 0.12 },
  colors: {
    back: "cockatielGrey",
    belly: "cockatielLight",
    head: "cockatielYellow",
    nape: "cockatielGrey",
    wing: "cockatielGrey",
    wingMark: "featherWhite",
    wingMarkStyle: "patch",
    cheek: "cockatielCheek",
    cheekSize: 0.45,
    tail: "cockatielGrey",
    legs: "birdLegs",
    iris: "irisDark",
  },
};

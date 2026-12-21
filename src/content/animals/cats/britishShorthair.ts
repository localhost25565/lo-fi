import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";

export const britishShorthair: Breed = {
  id: "britishShorthair",
  name: "British Shorthair",
  kind: "cat",
  moves: "walks",
  length: 0.48,
  speed: { walk: 0.5, run: 2 },
  food: { name: "cat food", mealsPerDay: 2, weightGain: 1.5 },
  mess: 0.15,
  space: { unit: "m²", min: 10, comfortable: 15 },
  needsFeatures: ["indoors"],
  traits: {
    grooming: { days: 7, sheds: 0.04 },
    enrichment: { days: 2 },
    scratching: { days: 1.5 },
  },
  price: 180,
  growth: { adultAge: 5, birthSize: 0.3 },
  breeding: { litter: [1, 3], chancePerDay: 0.35, restDays: 5 },
  care: [
    "Easygoing and calm.",
    "Its dense coat needs brushing once a week.",
    "Needs a scratching post, and toys to play with: play keeps it fit.",
    "Prone to weight gain, so portions matter.",
  ],
};

export const britishShorthairLook: QuadrupedLook = {
  model: "quadruped",
  body: { length: 0.3, width: 0.105, height: 0.105, elevation: 0.2, chest: 1.12 },
  neck: { length: 0.055, lean: 0.6 },
  head: { radius: 0.071, muzzle: 0.022, muzzleWidth: 0.66 },
  ears: { shape: "cat", size: 0.045 },
  tail: { length: 0.26, radius: 0.03, curl: 0.1, plume: 0.008 },
  legs: { radius: 0.028 },
  fluff: 0.012,
  colors: {
    back: "blueCoat",
    belly: "blueCoatLight",
    face: "blueCoat",
    legs: "blueCoat",
    nose: "blueCoat",
    iris: "irisCopper",
    innerEar: "innerEar",
    crisp: 0,
    bellyLine: 0.35,
  },
};

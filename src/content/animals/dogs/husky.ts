import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";

export const husky: Breed = {
  id: "husky",
  name: CONTENT_TEXT.breeds.husky.name,
  kind: "dog",
  moves: "walks",
  length: 0.85,
  speed: { walk: 1.3, run: 4.6 },
  food: { name: CONTENT_TEXT.breeds.husky.food.name, mealsPerDay: 2 },
  mess: 0.15,
  space: { unit: "m²", min: 30, comfortable: 50 },
  needsFeatures: [],
  traits: {
    exercise: { perDay: 3, yard: 0.25 },
    grooming: { days: 7, sheds: 0.25 },
    enrichment: { days: 1.5 },
  },
  price: 260,
  growth: { adultAge: 6, birthSize: 0.35 },
  breeding: { litter: [1, 3], chancePerDay: 0.35, restDays: 6 },
  care: CONTENT_TEXT.breeds.husky.care,
};

export const huskyLook: QuadrupedLook = {
  model: "quadruped",
  sculpted: true,
  body: { length: 0.58, width: 0.135, height: 0.16, elevation: 0.44, chest: 1.1 },
  neck: { length: 0.12, lean: 0.75 },
  head: { radius: 0.105, muzzle: 0.095, muzzleWidth: 0.62 },
  ears: { shape: "prick", size: 0.13 },
  tail: { length: 0.42, radius: 0.04, curl: 0.95, plume: 0.06 },
  legs: { radius: 0.043 },
  fluff: 0.026,
  colors: {
    back: "huskyDark",
    belly: "huskyWhite",
    face: "huskyWhite",
    legs: "huskyWhite",
    nose: "nose",
    iris: "irisBlue",
    innerEar: "huskyWhite",
    tailTip: "huskyWhite",
    crisp: 0.8,
    bellyLine: 0.55,
  },
};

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
  animal: "dog",
  body: { length: 0.61, width: 0.138, height: 0.16, elevation: 0.45 },
  head: { radius: 0.124, muzzle: 0.102, muzzleWidth: 0.62 },
  ears: { shape: "prick", size: 0.112 },
  tail: { length: 0.42, radius: 0.036, curl: 0.95, plume: 0.078 },
  legs: { radius: 0.045 },
  fluff: 0.026,
  colors: {
    back: "huskyDark",
    nose: "nose",
    iris: "irisBlue",
    innerEar: "innerEar",
    lips: "mouth",
  },
  markings: { mask: "huskyWhite", belly: "huskyWhite", tailTip: "huskyWhite" },
};

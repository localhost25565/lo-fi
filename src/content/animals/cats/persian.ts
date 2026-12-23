import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";

export const persian: Breed = {
  id: "persian",
  name: CONTENT_TEXT.breeds.persian.name,
  kind: "cat",
  moves: "walks",
  length: 0.45,
  speed: { walk: 0.45, run: 1.8 },
  food: { name: CONTENT_TEXT.breeds.persian.food.name, mealsPerDay: 2 },
  mess: 0.15,
  space: { unit: "m²", min: 10, comfortable: 15 },
  needsFeatures: ["indoors"],
  traits: {
    grooming: { days: 1, sheds: 0.06 },
    eyeCare: { days: 1 },
    enrichment: { days: 2.5 },
    scratching: { days: 1.5 },
  },
  price: 200,
  growth: { adultAge: 5, birthSize: 0.3 },
  breeding: { litter: [1, 3], chancePerDay: 0.35, restDays: 5 },
  care: CONTENT_TEXT.breeds.persian.care,
};

export const persianLook: QuadrupedLook = {
  model: "quadruped",
  animal: "cat",
  body: { length: 0.27, width: 0.076, height: 0.085, elevation: 0.17 },
  head: { radius: 0.07, muzzle: 0, muzzleWidth: 0.55 },
  ears: { shape: "prick", size: 0.044 },
  tail: { length: 0.22, radius: 0.026, curl: 0, plume: 0.03 },
  legs: { radius: 0.03 },
  fluff: 0.03,
  colors: {
    back: "persianCream",
    nose: "noseRose",
    iris: "irisCopper",
    innerEar: "innerEar",
    lips: "whiskerLine",
  },
  markings: {},
};

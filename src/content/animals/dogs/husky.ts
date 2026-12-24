import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { PaletteColor } from "../../../render/palette.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { DOG_WEAR, type PetOptions, type Variety, coatMarks, named, region } from "../options.ts";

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

const T = CONTENT_TEXT.pets;

export const huskyOptions: PetOptions = {
  slots: {
    coat: region(
      T.slots.coat,
      "coat",
      ["back"],
      named("huskyDark", "furBlack", "huskySilver", "huskyRed", "huskySable", "huskyWhite"),
    ),
    ...coatMarks(
      ["mask", "blaze", "brows", "bib", "belly", "socks", "tailTip"],
      named("huskyWhite", "furCream"),
    ),
    eyes: region(T.slots.eyes, "eyes", ["iris"], named("irisBlue", "irisBrown", "irisDark")),
    ...DOG_WEAR,
  },
  // Every color from black to pure white, most often with a white mask and underside.
  varieties: [
    { name: T.varieties.greyWhite, look: markedHusky("huskyDark", "irisBlue") },
    { name: T.varieties.blackWhite, look: markedHusky("furBlack", "irisBlue") },
    { name: T.varieties.redWhite, look: markedHusky("huskyRed", "irisBrown") },
    { name: T.varieties.sableWhite, look: markedHusky("huskySable", "irisBrown") },
    { name: T.varieties.white, look: { coat: "huskyWhite", eyes: "irisBlue" } },
  ],
};

function markedHusky(coat: PaletteColor, eyes: PaletteColor): Variety["look"] {
  return { coat, eyes, mask: "huskyWhite", belly: "huskyWhite", tailTip: "huskyWhite" };
}

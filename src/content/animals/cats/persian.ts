import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { CAT_WEAR, type PetOptions, coatMarks, named, region } from "../options.ts";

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

const T = CONTENT_TEXT.pets;
const POINTS = named("sealPoint", "blueCoat", "catChocolate", "catLilac", "catRed");

export const persianOptions: PetOptions = {
  slots: {
    coat: region(
      T.slots.coat,
      "coat",
      ["back"],
      named(
        "persianCream",
        "furWhite",
        "furBlack",
        "blueCoat",
        "catRed",
        "catSilver",
        "catGolden",
        "catChocolate",
      ),
    ),
    ...coatMarks(["blaze", "mask", "bib", "belly", "socks", "tailTip"], named("furWhite"), {
      mask: POINTS,
      socks: [...named("furWhite"), ...POINTS],
      tailTip: [...named("furWhite"), ...POINTS],
    }),
    eyes: region(
      T.slots.eyes,
      "eyes",
      ["iris"],
      named("irisCopper", "irisGreen", "irisBlue", "irisGold"),
    ),
    ...CAT_WEAR,
  },
  varieties: [
    { name: T.varieties.cream, look: { coat: "persianCream", eyes: "irisCopper" } },
    { name: T.varieties.white, look: { coat: "furWhite", eyes: "irisBlue" } },
    { name: T.varieties.silver, look: { coat: "catSilver", eyes: "irisGreen" } },
    { name: T.varieties.red, look: { coat: "catRed", eyes: "irisCopper" } },
    {
      name: T.varieties.blackWhite,
      look: {
        coat: "furBlack",
        blaze: "furWhite",
        bib: "furWhite",
        belly: "furWhite",
        eyes: "irisCopper",
      },
    },
    {
      name: T.varieties.colorpoint,
      look: {
        coat: "persianCream",
        mask: "sealPoint",
        socks: "sealPoint",
        tailTip: "sealPoint",
        eyes: "irisBlue",
      },
    },
  ],
};

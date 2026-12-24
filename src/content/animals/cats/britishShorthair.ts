import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { CAT_WEAR, type PetOptions, coatMarks, named, region } from "../options.ts";

export const britishShorthair: Breed = {
  id: "britishShorthair",
  name: CONTENT_TEXT.breeds.britishShorthair.name,
  kind: "cat",
  moves: "walks",
  length: 0.48,
  speed: { walk: 0.5, run: 2 },
  food: { name: CONTENT_TEXT.breeds.britishShorthair.food.name, mealsPerDay: 2, weightGain: 1.5 },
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
  care: CONTENT_TEXT.breeds.britishShorthair.care,
};

export const britishShorthairLook: QuadrupedLook = {
  model: "quadruped",
  animal: "cat",
  body: { length: 0.29, width: 0.07, height: 0.075, elevation: 0.2 },
  head: { radius: 0.06, muzzle: 0.022, muzzleWidth: 0.66 },
  ears: { shape: "prick", size: 0.045 },
  tail: { length: 0.22, radius: 0.0185, curl: 0, plume: 0 },
  legs: { radius: 0.0275 },
  fluff: 0.004,
  colors: {
    back: "blueCoat",
    nose: "noseRose",
    iris: "irisCopper",
    innerEar: "innerEar",
    lips: "whiskerLine",
  },
  markings: { blaze: "furWhite", bib: "furWhite", socks: "furWhite" },
};

const T = CONTENT_TEXT.pets;
const POINTS = named("sealPoint", "blueCoat", "catChocolate", "catLilac", "catRed");

export const britishShorthairOptions: PetOptions = {
  slots: {
    coat: region(
      T.slots.coat,
      "coat",
      ["back"],
      named(
        "blueCoat",
        "furBlack",
        "furWhite",
        "catCream",
        "catRed",
        "catChocolate",
        "catLilac",
        "catIvory",
      ),
    ),
    // White with any color, or the dark mask, feet and tail of a colorpoint.
    ...coatMarks(["blaze", "mask", "bib", "belly", "socks", "tailTip"], named("furWhite"), {
      mask: POINTS,
      socks: [...named("furWhite"), ...POINTS],
      tailTip: [...named("furWhite"), ...POINTS],
    }),
    eyes: region(
      T.slots.eyes,
      "eyes",
      ["iris"],
      named("irisCopper", "irisGold", "irisGreen", "irisBlue"),
    ),
    ...CAT_WEAR,
  },
  varieties: [
    {
      name: T.varieties.blueWhite,
      look: {
        coat: "blueCoat",
        blaze: "furWhite",
        bib: "furWhite",
        socks: "furWhite",
        eyes: "irisCopper",
      },
    },
    { name: T.varieties.blue, look: { coat: "blueCoat", eyes: "irisCopper" } },
    {
      name: T.varieties.blackWhite,
      look: {
        coat: "furBlack",
        blaze: "furWhite",
        bib: "furWhite",
        socks: "furWhite",
        eyes: "irisGold",
      },
    },
    { name: T.varieties.cream, look: { coat: "catCream", eyes: "irisCopper" } },
    { name: T.varieties.lilac, look: { coat: "catLilac", eyes: "irisCopper" } },
    {
      name: T.varieties.colorpoint,
      look: {
        coat: "catIvory",
        mask: "sealPoint",
        socks: "sealPoint",
        tailTip: "sealPoint",
        eyes: "irisBlue",
      },
    },
  ],
};

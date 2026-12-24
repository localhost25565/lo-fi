import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { DOG_WEAR, type PetOptions, coatMarks, named, region } from "../options.ts";

export const goldenRetriever: Breed = {
  id: "goldenRetriever",
  name: CONTENT_TEXT.breeds.goldenRetriever.name,
  kind: "dog",
  moves: "walks",
  length: 0.9,
  speed: { walk: 1.1, run: 3.6 },
  food: { name: CONTENT_TEXT.breeds.goldenRetriever.food.name, mealsPerDay: 2, weightGain: 1.5 },
  mess: 0.15,
  space: { unit: "m²", min: 20, comfortable: 40 },
  needsFeatures: [],
  traits: {
    exercise: { perDay: 2, yard: 0.5 },
    grooming: { days: 3, sheds: 0.12 },
    enrichment: { days: 2 },
  },
  price: 250,
  growth: { adultAge: 6, birthSize: 0.35 },
  breeding: { litter: [1, 3], chancePerDay: 0.35, restDays: 6 },
  care: CONTENT_TEXT.breeds.goldenRetriever.care,
};

export const goldenRetrieverLook: QuadrupedLook = {
  model: "quadruped",
  animal: "dog",
  body: { length: 0.68, width: 0.145, height: 0.165, elevation: 0.5 },
  head: { radius: 0.134, muzzle: 0.12, muzzleWidth: 0.7 },
  ears: { shape: "drop", size: 0.145 },
  tail: { length: 0.42, radius: 0.034, curl: 0.3, plume: 0.045 },
  legs: { radius: 0.046 },
  fluff: 0.018,
  colors: {
    back: "goldenCoat",
    nose: "nose",
    iris: "irisBrown",
    innerEar: "goldenCoat",
    lips: "mouth",
  },
  markings: { brows: "goldenBrow", blaze: "goldenLight", socks: "goldenLight" },
};

const T = CONTENT_TEXT.pets;

export const goldenRetrieverOptions: PetOptions = {
  slots: {
    coat: region(
      T.slots.coat,
      "coat",
      ["back", "innerEar"],
      named("goldenCream", "goldenPale", "goldenCoat", "goldenDeep"),
    ),
    ...coatMarks(
      ["blaze", "brows", "bib", "belly", "socks", "tailTip"],
      named("goldenLight", "goldenCream", "goldenBrow", "goldenPale"),
    ),
    eyes: region(T.slots.eyes, "eyes", ["iris"], named("irisBrown", "irisDark")),
    ...DOG_WEAR,
  },
  // The breed is golden, from pale to deep, with lighter fur underneath.
  varieties: [
    {
      name: T.varieties.golden,
      look: {
        coat: "goldenCoat",
        brows: "goldenBrow",
        blaze: "goldenLight",
        socks: "goldenLight",
        eyes: "irisBrown",
      },
    },
    {
      name: T.varieties.lightGolden,
      look: {
        coat: "goldenPale",
        blaze: "goldenLight",
        bib: "goldenLight",
        socks: "goldenLight",
        tailTip: "goldenLight",
        eyes: "irisDark",
      },
    },
    {
      name: T.varieties.darkGolden,
      look: {
        coat: "goldenDeep",
        brows: "goldenPale",
        blaze: "goldenBrow",
        bib: "goldenPale",
        tailTip: "goldenPale",
        eyes: "irisDark",
      },
    },
    {
      name: T.varieties.cream,
      look: { coat: "goldenCream", blaze: "goldenLight", bib: "goldenLight", eyes: "irisDark" },
    },
  ],
};

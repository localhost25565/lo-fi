import type { QuadrupedLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";

export const goldenRetriever: Breed = {
  id: "goldenRetriever",
  name: "Golden Retriever",
  kind: "dog",
  moves: "walks",
  length: 0.9,
  speed: { walk: 1.1, run: 3.6 },
  food: { name: "dog kibble", mealsPerDay: 2, weightGain: 1.5 },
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
  care: [
    "Needs a walk every day as well as play: a yard alone isn't enough.",
    "Sheds a lot: brush it a few times a week, and daily when it sheds most.",
    "Loves to fetch and chew: without toys and play it gets bored.",
    "Gains weight easily, so measure meals: no extra portions.",
  ],
};

export const goldenRetrieverLook: QuadrupedLook = {
  model: "quadruped",
  body: { length: 0.6, width: 0.15, height: 0.17, elevation: 0.5, chest: 1.15 },
  neck: { length: 0.2, lean: 0.6 },
  head: { radius: 0.105, muzzle: 0.13, muzzleWidth: 0.55 },
  ears: { shape: "drop", size: 0.12 },
  tail: { length: 0.46, radius: 0.032, curl: 0.3, plume: 0.05 },
  legs: { radius: 0.04 },
  fluff: 0.015,
  colors: {
    back: "goldenCoat",
    belly: "goldenLight",
    face: "goldenCoat",
    legs: "goldenCoat",
    nose: "nose",
    iris: "irisBrown",
    innerEar: "goldenCoat",
    tailTip: "goldenLight",
    crisp: 0.1,
    bellyLine: 0.45,
  },
};

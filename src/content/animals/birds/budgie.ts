import type { BirdLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { type PetOptions, marking, named, region } from "../options.ts";

export const budgie: Breed = {
  id: "budgie",
  name: CONTENT_TEXT.breeds.budgie.name,
  fullName: CONTENT_TEXT.breeds.budgie.fullName,
  kind: "bird",
  moves: "flies",
  length: 0.18,
  speed: { walk: 0.35, run: 0.9 },
  food: { name: CONTENT_TEXT.breeds.budgie.food.name, mealsPerDay: 2 },
  mess: 0.15,
  space: { unit: "m²", min: 0.25, comfortable: 0.4 },
  needsFeatures: ["perches"],
  traits: {
    company: { with: "bird" },
    enrichment: { days: 1.5 },
    outings: { days: 1 },
  },
  price: 40,
  growth: { adultAge: 3, birthSize: 0.5 },
  breeding: { litter: [1, 3], chancePerDay: 0.4, restDays: 4 },
  care: CONTENT_TEXT.breeds.budgie.care,
};

export const budgieLook: BirdLook = {
  model: "bird",
  body: { length: 0.08, radius: 0.023 },
  head: { radius: 0.0175 },
  beak: { size: 0.011, color: "beakHorn", cere: "cereBlue" },
  tail: { length: 0.095, width: 0.016 },
  wing: { length: 0.07 },
  colors: {
    back: "budgieGreen",
    belly: "budgieLight",
    head: "budgieYellow",
    nape: "budgieBar",
    wing: "budgieYellow",
    wingMark: "budgieBar",
    wingMarkStyle: "bars",
    cheek: "budgieCheek",
    cheekSize: 0.24,
    tail: "budgieCheek",
    legs: "birdLegs",
  },
};

const T = CONTENT_TEXT.pets;

export const budgieOptions: PetOptions = {
  slots: {
    coat: region(
      T.slots.body,
      "colors",
      ["back"],
      named(
        "budgieGreen",
        "budgieSky",
        "budgieCobalt",
        "budgieViolet",
        "budgieGrey",
        "budgieYellow",
        "featherWhite",
      ),
    ),
    breast: region(
      T.slots.breast,
      "colors",
      ["belly"],
      named(
        "budgieLight",
        "budgieSkyLight",
        "budgieVioletLight",
        "budgieGreyLight",
        "budgieYellow",
        "featherWhite",
      ),
    ),
    face: region(
      T.slots.faceAndWings,
      "colors",
      ["head", "wing"],
      named("budgieYellow", "featherWhite"),
    ),
    wingMarks: marking(
      T.slots.bars,
      "colors",
      ["nape", "wingMark"],
      named("budgieBar", "budgieBarGrey"),
    ),
    cheeks: marking(
      T.slots.cheeks,
      "colors",
      ["cheek"],
      named("budgieCheek", "budgieViolet", "budgieGreyLight", "featherWhite"),
    ),
    tail: region(
      T.slots.tail,
      "colors",
      ["tail"],
      named("budgieCheek", "budgieCobalt", "budgieGrey", "budgieYellow", "featherWhite"),
    ),
  },
  // Wild budgies are green with a yellow face; blue ones have a white face.
  varieties: [
    {
      name: T.varieties.green,
      look: {
        coat: "budgieGreen",
        breast: "budgieLight",
        face: "budgieYellow",
        wingMarks: "budgieBar",
        cheeks: "budgieCheek",
        tail: "budgieCheek",
      },
    },
    {
      name: T.varieties.skyBlue,
      look: {
        coat: "budgieSky",
        breast: "budgieSkyLight",
        face: "featherWhite",
        wingMarks: "budgieBar",
        cheeks: "budgieViolet",
        tail: "budgieCobalt",
      },
    },
    {
      name: T.varieties.violet,
      look: {
        coat: "budgieViolet",
        breast: "budgieVioletLight",
        face: "featherWhite",
        wingMarks: "budgieBar",
        cheeks: "budgieViolet",
        tail: "budgieCobalt",
      },
    },
    {
      name: T.varieties.grey,
      look: {
        coat: "budgieGrey",
        breast: "budgieGreyLight",
        face: "featherWhite",
        wingMarks: "budgieBar",
        cheeks: "budgieGreyLight",
        tail: "budgieGrey",
      },
    },
    {
      name: T.varieties.lutino,
      look: {
        coat: "budgieYellow",
        breast: "budgieYellow",
        face: "budgieYellow",
        cheeks: "featherWhite",
        tail: "budgieYellow",
      },
    },
    {
      name: T.varieties.albino,
      look: {
        coat: "featherWhite",
        breast: "featherWhite",
        face: "featherWhite",
        tail: "featherWhite",
      },
    },
  ],
};

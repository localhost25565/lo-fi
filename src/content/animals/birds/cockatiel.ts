import type { BirdLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { type PetOptions, marking, named, region } from "../options.ts";

export const cockatiel: Breed = {
  id: "cockatiel",
  name: CONTENT_TEXT.breeds.cockatiel.name,
  kind: "bird",
  moves: "flies",
  length: 0.3,
  speed: { walk: 0.35, run: 1 },
  food: { name: CONTENT_TEXT.breeds.cockatiel.food.name, mealsPerDay: 2 },
  mess: 0.15,
  space: { unit: "m²", min: 0.4, comfortable: 0.6 },
  needsFeatures: ["perches"],
  traits: {
    company: { with: "bird" },
    enrichment: { days: 2 },
    outings: { days: 1 },
    nightFrights: true,
  },
  price: 70,
  growth: { adultAge: 4, birthSize: 0.5 },
  breeding: { litter: [1, 2], chancePerDay: 0.4, restDays: 4 },
  care: CONTENT_TEXT.breeds.cockatiel.care,
};

export const cockatielLook: BirdLook = {
  model: "bird",
  body: { length: 0.12, radius: 0.034 },
  head: { radius: 0.025 },
  beak: { size: 0.015, color: "beakGrey" },
  crest: { length: 0.06, color: "cockatielYellow" },
  tail: { length: 0.15, width: 0.026 },
  wing: { length: 0.12 },
  colors: {
    back: "cockatielGrey",
    belly: "cockatielLight",
    head: "cockatielYellow",
    nape: "cockatielGrey",
    wing: "cockatielGrey",
    wingMark: "featherWhite",
    wingMarkStyle: "patch",
    cheek: "cockatielCheek",
    cheekSize: 0.38,
    tail: "cockatielGrey",
    legs: "birdLegs",
  },
};

const T = CONTENT_TEXT.pets;

export const cockatielOptions: PetOptions = {
  slots: {
    coat: region(
      T.slots.body,
      "colors",
      ["back", "nape", "wing"],
      named("cockatielGrey", "cockatielCinnamon", "cockatielPale", "featherWhite"),
    ),
    breast: region(
      T.slots.breast,
      "colors",
      ["belly"],
      named("cockatielLight", "cockatielFawn", "cockatielPale", "featherWhite"),
    ),
    face: region(
      T.slots.face,
      "colors",
      ["head", "crest"],
      named("cockatielYellow", "cockatielPale", "cockatielLight", "featherWhite"),
    ),
    wingMarks: marking(T.slots.wingPatch, "colors", ["wingMark"], named("featherWhite")),
    cheeks: marking(T.slots.cheeks, "colors", ["cheek"], named("cockatielCheek", "cockatielPeach")),
    tail: region(
      T.slots.tail,
      "colors",
      ["tail"],
      named("cockatielGrey", "cockatielCinnamon", "cockatielYellow", "featherWhite"),
    ),
  },
  varieties: [
    {
      name: T.varieties.grey,
      look: {
        coat: "cockatielGrey",
        breast: "cockatielLight",
        face: "cockatielYellow",
        wingMarks: "featherWhite",
        cheeks: "cockatielCheek",
        tail: "cockatielGrey",
      },
    },
    {
      name: T.varieties.lutino,
      look: {
        coat: "cockatielPale",
        breast: "featherWhite",
        face: "cockatielYellow",
        wingMarks: "featherWhite",
        cheeks: "cockatielCheek",
        tail: "cockatielYellow",
      },
    },
    {
      name: T.varieties.cinnamon,
      look: {
        coat: "cockatielCinnamon",
        breast: "cockatielFawn",
        face: "cockatielYellow",
        wingMarks: "featherWhite",
        cheeks: "cockatielCheek",
        tail: "cockatielCinnamon",
      },
    },
    // The mutation that takes the yellow and orange away.
    {
      name: T.varieties.whiteFaced,
      look: {
        coat: "cockatielGrey",
        breast: "cockatielLight",
        face: "featherWhite",
        wingMarks: "featherWhite",
        tail: "cockatielGrey",
      },
    },
  ],
};

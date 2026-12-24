import type { FishLook } from "../../../render/models/looks.ts";
import type { Breed } from "../../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../../text/content.ts";
import { type PetOptions, named, region } from "../options.ts";

export const betta: Breed = {
  id: "betta",
  name: CONTENT_TEXT.breeds.betta.name,
  fullName: CONTENT_TEXT.breeds.betta.fullName,
  kind: "fish",
  moves: "swims",
  length: 0.07,
  speed: { walk: 0.035, run: 0.1 },
  food: { name: CONTENT_TEXT.breeds.betta.food.name, mealsPerDay: 1 },
  mess: 0.4,
  space: { unit: "gal", min: 5, comfortable: 5 },
  needsFeatures: ["water"],
  traits: {
    aquatic: { minTemp: 24, maxTemp: 28 },
    cover: { days: 2 },
  },
  price: 20,
  growth: { adultAge: 3, birthSize: 0.25 },
  breeding: { litter: [1, 3], chancePerDay: 0.4, restDays: 4 },
  care: CONTENT_TEXT.breeds.betta.care,
};

export const bettaLook: FishLook = {
  model: "fish",
  body: { length: 0.05, height: 0.019, width: 0.0105 },
  tail: { length: 0.036, height: 0.034, fork: 0, flow: 1 },
  dorsal: { length: 0.018, height: 0.011, start: 0.47 },
  anal: { length: 0.03, height: 0.013, start: 0.3 },
  pectoral: 0.008,
  colors: {
    back: "bettaPearl",
    belly: "bettaPearl",
    fin: "bettaRed",
    finEdge: "bettaPale",
    blush: 0.8,
  },
};

const T = CONTENT_TEXT.pets;
const COLORS = named(
  "bettaPearl",
  "bettaRed",
  "bettaBlue",
  "bettaTurquoise",
  "bettaBlack",
  "bettaYellow",
  "bettaLavender",
);

export const bettaOptions: PetOptions = {
  slots: {
    coat: region(T.slots.body, "colors", ["back"], COLORS),
    belly: region(T.slots.belly, "colors", ["belly"], COLORS),
    fins: region(T.slots.fins, "colors", ["fin"], COLORS),
    finEdges: region(
      T.slots.finEdges,
      "colors",
      ["finEdge"],
      [...named("bettaPale", "bettaSky"), ...COLORS],
    ),
  },
  varieties: [
    // A pale body with colored fins.
    {
      name: T.varieties.cambodian,
      look: { coat: "bettaPearl", belly: "bettaPearl", fins: "bettaRed", finEdges: "bettaPale" },
    },
    {
      name: T.varieties.royalBlue,
      look: { coat: "bettaBlue", belly: "bettaBlue", fins: "bettaBlue", finEdges: "bettaSky" },
    },
    {
      name: T.varieties.turquoise,
      look: {
        coat: "bettaTurquoise",
        belly: "bettaTurquoise",
        fins: "bettaTurquoise",
        finEdges: "bettaSky",
      },
    },
    {
      name: T.varieties.red,
      look: { coat: "bettaRed", belly: "bettaRed", fins: "bettaRed", finEdges: "bettaRed" },
    },
    // A dark or blue body with yellow fins.
    {
      name: T.varieties.mustardGas,
      look: { coat: "bettaBlue", belly: "bettaBlue", fins: "bettaYellow", finEdges: "bettaYellow" },
    },
    {
      name: T.varieties.melano,
      look: {
        coat: "bettaBlack",
        belly: "bettaBlack",
        fins: "bettaBlack",
        finEdges: "bettaLavender",
      },
    },
  ],
};

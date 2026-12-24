import type { PetOptions } from "./options.ts";
import type { Look } from "../../render/models/looks.ts";
import type { Breed } from "../../sim/entities/breed.ts";
import { budgie, budgieLook, budgieOptions } from "./birds/budgie.ts";
import { cockatiel, cockatielLook, cockatielOptions } from "./birds/cockatiel.ts";
import {
  britishShorthair,
  britishShorthairLook,
  britishShorthairOptions,
} from "./cats/britishShorthair.ts";
import { persian, persianLook, persianOptions } from "./cats/persian.ts";
import {
  goldenRetriever,
  goldenRetrieverLook,
  goldenRetrieverOptions,
} from "./dogs/goldenRetriever.ts";
import { husky, huskyLook, huskyOptions } from "./dogs/husky.ts";
import { betta, bettaLook, bettaOptions } from "./fish/betta.ts";
import { goldfish, goldfishLook, goldfishOptions } from "./fish/goldfish.ts";

/** Every breed in the game, by id. */
export const BREEDS: Readonly<Record<string, Breed>> = Object.fromEntries(
  [goldenRetriever, husky, betta, goldfish, budgie, cockatiel, persian, britishShorthair].map(
    (breed) => [breed.id, breed],
  ),
);

/** What each breed looks like, by breed id. */
export const LOOKS: Readonly<Record<string, Look>> = {
  goldenRetriever: goldenRetrieverLook,
  husky: huskyLook,
  betta: bettaLook,
  goldfish: goldfishLook,
  budgie: budgieLook,
  cockatiel: cockatielLook,
  persian: persianLook,
  britishShorthair: britishShorthairLook,
};

/** What the player can change on each breed, by breed id. */
export const PET_OPTIONS: Readonly<Record<string, PetOptions>> = {
  goldenRetriever: goldenRetrieverOptions,
  husky: huskyOptions,
  betta: bettaOptions,
  goldfish: goldfishOptions,
  budgie: budgieOptions,
  cockatiel: cockatielOptions,
  persian: persianOptions,
  britishShorthair: britishShorthairOptions,
};

import type { Look } from "../../render/models/looks.ts";
import type { Breed } from "../../sim/entities/breed.ts";
import { budgie, budgieLook } from "./birds/budgie.ts";
import { cockatiel, cockatielLook } from "./birds/cockatiel.ts";
import { britishShorthair, britishShorthairLook } from "./cats/britishShorthair.ts";
import { persian, persianLook } from "./cats/persian.ts";
import { goldenRetriever, goldenRetrieverLook } from "./dogs/goldenRetriever.ts";
import { husky, huskyLook } from "./dogs/husky.ts";
import { betta, bettaLook } from "./fish/betta.ts";
import { goldfish, goldfishLook } from "./fish/goldfish.ts";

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

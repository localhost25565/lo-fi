import type { Animal } from "../entities/animal.ts";
import type { Feature } from "../entities/breed.ts";
import { Habitat, type HabitatKind } from "./habitat.ts";

/** Cats without a litter box soil the house this much more. */
const NO_LITTER_BOX = 2;

/** A room in the house, open at the front like a dollhouse. Indoors, at room temperature. */
export class House extends Habitat {
  override get kind(): HabitatKind {
    return "house";
  }

  override get features(): readonly Feature[] {
    return ["indoors"];
  }

  override messScale(animal: Animal): number {
    return animal.breed.kind === "cat" && !this.layout.hasGear("litterBox") ? NO_LITTER_BOX : 1;
  }
}

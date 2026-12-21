import type { Feature } from "../entities/breed.ts";
import { Habitat, type HabitatKind } from "./habitat.ts";

/** A room in the house, open at the front like a dollhouse. Indoors, at room temperature. */
export class House extends Habitat {
  override get kind(): HabitatKind {
    return "house";
  }

  override get features(): readonly Feature[] {
    return ["indoors"];
  }
}

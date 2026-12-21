import type { Feature } from "../entities/breed.ts";
import { Habitat, type HabitatKind } from "./habitat.ts";

/** A fenced yard. Outdoors: warmer by day, cooler at night. */
export class Yard extends Habitat {
  override get kind(): HabitatKind {
    return "yard";
  }

  override get features(): readonly Feature[] {
    return ["outdoors"];
  }

  override temperature(daylight: number): number {
    return 14 + 10 * daylight;
  }
}

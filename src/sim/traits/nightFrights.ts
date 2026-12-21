import type { Animal } from "../entities/animal.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/**
 * Panics in the dark ("night frights", cockatiels): at night with no night
 * light, it sleeps badly, so its rest comes back slowly and it tires.
 */
export class NightFrights extends Trait {
  override update(animal: Animal, dt: number, ctx: StepContext): void {
    if (!ctx.night || !animal.isSleeping) return;
    if (animal.habitat?.layout.hasGear("nightLight")) return;
    // Wakes and flaps now and then: most of the night's rest is lost.
    animal.rest.add(-dt / 160);
  }
}

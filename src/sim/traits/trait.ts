import type { Animal } from "../entities/animal.ts";
import type { StepContext } from "../step.ts";

/**
 * A small piece an animal is built from: it adds needs and updates them. Breeds
 * list their traits in their data (`traits: { exercise: { perDay: 2 } }`), so a
 * new animal is data, and only something truly new needs a new trait class.
 */
export class Trait {
  /** Adds this trait's needs. Called once, when the animal is made. */
  attach(_animal: Animal): void {}

  /** Updates this trait's needs, a few times a second. */
  update(_animal: Animal, _dt: number, _ctx: StepContext): void {}

  /** True if the animal wants a run now (a trait can make it more active). */
  wantsToRun(_animal: Animal): boolean {
    return false;
  }
}

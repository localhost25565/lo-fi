import type { Animal } from "../entities/animal.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/**
 * Eyes that need wiping (flat-faced breeds such as the Persian): their short
 * tear ducts let tears spill over, staining the fur and, left alone, sore
 * skin. The need falls over about `days` game days and a gentle wipe with a
 * damp cloth fills it. Left too long it harms health a little: never an
 * emergency, but a pet that's uncomfortable.
 */
export class EyeCare extends Trait {
  readonly days: number;
  #need: Need | null = null;

  constructor(settings: { days: number }) {
    super();
    this.days = settings.days;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: "eyes", low: 0.2, noticeBelow: 0.45, weight: 0.25 }),
    );
  }

  override update(_animal: Animal, dt: number, ctx: StepContext): void {
    // From freshly wiped to "teary eyes" in about `days`.
    this.#need?.add((-0.6 * dt) / ctx.cycle / this.days);
  }
}

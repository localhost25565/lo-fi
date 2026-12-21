import type { Animal } from "../entities/animal.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/**
 * A coat that needs brushing: the grooming need falls over `days` game days
 * (a long-coated Persian daily, a British Shorthair weekly) and brushing fills
 * it. Coats that shed leave loose fur about the home, more when unbrushed.
 */
export class Grooming extends Trait {
  readonly days: number;
  readonly sheds: number;
  #need: Need | null = null;

  constructor(settings: { days: number; sheds?: number }) {
    super();
    this.days = settings.days;
    this.sheds = settings.sheds ?? 0;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: "grooming", low: 0.2, noticeBelow: 0.45, weight: 0.35 }),
    );
  }

  override update(animal: Animal, dt: number, ctx: StepContext): void {
    const need = this.#need;
    if (!need) return;
    const days = dt / ctx.cycle;
    // From freshly brushed to "needs brushing" in about `days`.
    need.add((-0.7 * days) / this.days);
    if (this.sheds > 0 && !animal.away)
      animal.habitat?.soil(this.sheds * (1.2 - need.value) * days);
  }
}

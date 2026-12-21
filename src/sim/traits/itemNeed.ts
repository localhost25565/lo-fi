import type { Animal } from "../entities/animal.ts";
import { Need, type NeedId } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/**
 * A need that items meet (toys for fun, a scratching post, plants to hide in):
 * it falls over about `days` game days, and the pet goes to an item that offers
 * it when it's getting low. With no such item, the need runs down and the pet
 * shows it, which teaches the player what to buy.
 */
export class ItemNeed extends Trait {
  readonly days: number;
  readonly needId: NeedId;
  #need: Need | null = null;

  constructor(need: NeedId, settings: { days: number }) {
    super();
    this.needId = need;
    this.days = settings.days;
  }

  override get itemNeed(): NeedId | null {
    return this.needId;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: this.needId, low: 0.2, noticeBelow: 0.4, weight: 0.3 }, 0.9),
    );
  }

  override update(animal: Animal, dt: number, ctx: StepContext): void {
    // Out with the player, it has plenty to do.
    if (animal.away) return;
    this.#need?.add((-0.6 * dt) / (this.days * ctx.cycle));
  }
}

/** Gets bored without toys. */
export class Enrichment extends ItemNeed {
  constructor(settings: { days: number }) {
    super("fun", settings);
  }
}

/** Cats need to scratch. */
export class Scratching extends ItemNeed {
  constructor(settings: { days: number }) {
    super("scratch", settings);
  }
}

/** Fish need places to hide. */
export class Cover extends ItemNeed {
  constructor(settings: { days: number }) {
    super("cover", settings);
  }
}

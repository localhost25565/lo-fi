import type { Animal } from "../entities/animal.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/** Degrees outside the right range at which cold or heat is as bad as it gets. */
const WORST_DEGREES = 5;

/**
 * Lives in water: needs clean water (instead of a clean floor) at the right
 * temperature. Too cold or too warm both harm it.
 */
export class Aquatic extends Trait {
  readonly minTemp: number;
  readonly maxTemp: number;
  #water: Need | null = null;
  #warmth: Need | null = null;

  constructor(settings: { minTemp: number; maxTemp: number }) {
    super();
    this.minTemp = settings.minTemp;
    this.maxTemp = settings.maxTemp;
  }

  override attach(animal: Animal): void {
    this.#water = animal.addNeed(new Need({ id: "water", low: 0.5, noticeBelow: 0.7 }));
    // Warmth: 0.5 is ideal, the right range is 0.3 to 0.7, outside it harms.
    this.#warmth = animal.addNeed(
      new Need(
        { id: "warmth", low: 0.3, high: 0.7, noticeBelow: 0.3, noticeAbove: 0.7, weight: 0.8 },
        0.5,
      ),
    );
  }

  override update(animal: Animal, _dt: number, ctx: StepContext): void {
    const habitat = animal.habitat;
    if (!habitat) return;
    this.#water?.set(habitat.cleanliness);
    this.#warmth?.set(this.warmthFor(habitat.temperature(ctx.daylight)));
  }

  /** Maps a water temperature onto the warmth need's 0 to 1 scale. */
  warmthFor(temperature: number): number {
    const { minTemp, maxTemp } = this;
    if (temperature < minTemp)
      return 0.3 * Math.max(0, 1 - (minTemp - temperature) / WORST_DEGREES);
    if (temperature > maxTemp)
      return 0.7 + 0.3 * Math.min(1, (temperature - maxTemp) / WORST_DEGREES);
    return 0.3 + (0.4 * (temperature - minTemp)) / Math.max(1e-9, maxTemp - minTemp);
  }
}

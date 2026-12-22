/** Every need the game knows. Traits add their own (exercise, company, water, grooming…). */
export type NeedId =
  | "food"
  | "rest"
  | "clean"
  | "water"
  | "warmth"
  | "exercise"
  | "company"
  | "space"
  | "grooming"
  | "eyes"
  | "fun"
  | "scratch"
  | "cover"
  | "outing";

/** How a need is doing, from fine to harmful. */
export type NeedLevel = "ok" | "notice" | "harm";

export type NeedSpec = {
  id: NeedId;
  /** Below this the need harms health. */
  low: number;
  /** Above this the need harms health (too much, like overfeeding). Default: none. */
  high?: number;
  /** Highest value it can reach. Default: 1. */
  max?: number;
  /** Where harm below `low` is worst (severity 1). Default: 0. */
  floor?: number;
  /** A first, harmless sign below this value (before `low`). Default: `low`. */
  noticeBelow?: number;
  /** A first, harmless sign above this value (before `high`). Default: `high`. */
  noticeAbove?: number;
  /** How much this need weighs on health when it harms (0 to 1). Default: 1. */
  weight?: number;
};

export type NeedJSON = { id: NeedId; value: number };

/**
 * One need, like hunger or a clean home. Its value is how well the need is met:
 * 1 is fully met, 0 is not at all. Some needs can go above 1 (food: overfed).
 * Inside its band [low, high] a need is fine; outside it harms health, more the
 * further out it goes. Just before the band's edges it shows a harmless first sign.
 */
export class Need {
  readonly id: NeedId;
  readonly low: number;
  readonly high: number;
  readonly max: number;
  readonly floor: number;
  readonly noticeBelow: number;
  readonly noticeAbove: number;
  readonly weight: number;
  #value: number;

  constructor(spec: NeedSpec, value = 1) {
    this.id = spec.id;
    this.low = spec.low;
    this.max = spec.max ?? 1;
    this.high = spec.high ?? this.max;
    this.floor = spec.floor ?? 0;
    this.noticeBelow = spec.noticeBelow ?? this.low;
    this.noticeAbove = spec.noticeAbove ?? this.high;
    this.weight = spec.weight ?? 1;
    if (!(this.floor <= this.low && this.low <= this.high && this.high <= this.max)) {
      throw new RangeError(`Need ${this.id}: needs floor <= low <= high <= max`);
    }
    this.#value = 0;
    this.set(value);
  }

  get value(): number {
    return this.#value;
  }

  set(value: number): void {
    this.#value = Math.min(this.max, Math.max(0, Number.isFinite(value) ? value : 0));
  }

  add(amount: number): void {
    this.set(this.#value + amount);
  }

  /** True when the value is below the band (hungry, dirty…), as opposed to above it. */
  get isLow(): boolean {
    return this.#value < this.noticeBelow;
  }

  /** True when there's too much (overfed). */
  get isHigh(): boolean {
    return this.#value > this.noticeAbove;
  }

  /** How badly the need is harming health right now: 0 (not at all) to 1 (as bad as it gets). */
  get severity(): number {
    const v = this.#value;
    if (v < this.low) return Math.min(1, (this.low - v) / Math.max(1e-9, this.low - this.floor));
    if (v > this.high) return Math.min(1, (v - this.high) / Math.max(1e-9, this.max - this.high));
    return 0;
  }

  get level(): NeedLevel {
    if (this.severity > 0) return "harm";
    if (this.isLow || this.isHigh) return "notice";
    return "ok";
  }

  toJSON(): NeedJSON {
    return { id: this.id, value: this.#value };
  }
}

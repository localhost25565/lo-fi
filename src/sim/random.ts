/** Saved form of a {@link Random}: its whole state is one 32-bit number. */
export type RandomJSON = { state: number };

/**
 * Seeded random numbers (mulberry32). The game never calls `Math.random()`:
 * the same seed always gives the same sequence, on every machine.
 */
export class Random {
  #state: number;

  constructor(seed: number) {
    this.#state = seed >>> 0;
  }

  /** A float in [0, 1). */
  next(): number {
    this.#state = (this.#state + 0x6d2b79f5) >>> 0;
    let t = this.#state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A float in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** An integer in [min, max], both included. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with probability `p` (0 to 1). */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** One item of a non-empty list. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError("Random.pick: empty list");
    return items[this.int(0, items.length - 1)] as T;
  }

  toJSON(): RandomJSON {
    return { state: this.#state };
  }

  static fromJSON(json: RandomJSON): Random {
    const random = new Random(0);
    random.#state = json.state >>> 0;
    return random;
  }
}

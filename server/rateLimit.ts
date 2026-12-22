/**
 * Per-client request limits: a token bucket per key (the client's address).
 * Each key may make `burst` requests at once, refilled at `perMinute`. Keys
 * live only in memory and are forgotten once their bucket is full again, so
 * addresses are never stored. `now` is passed in, so tests are deterministic.
 */
export type Limit = { perMinute: number; burst: number };

type Bucket = { tokens: number; at: number };

export class RateLimiter {
  readonly limit: Limit;
  #buckets = new Map<string, Bucket>();
  #now: () => number;
  #lastSweep: number;

  constructor(limit: Limit, now: () => number = Date.now) {
    this.limit = limit;
    this.#now = now;
    this.#lastSweep = now();
  }

  /** Milliseconds `key` must wait before its next request (0: allowed now, and counted). */
  take(key: string, cost = 1): number {
    const now = this.#now();
    const rate = this.limit.perMinute / 60_000;
    if (now - this.#lastSweep > 60_000) this.#sweep(now, rate);
    let bucket = this.#buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.limit.burst, at: now };
      this.#buckets.set(key, bucket);
    } else {
      bucket.tokens = Math.min(this.limit.burst, bucket.tokens + (now - bucket.at) * rate);
      bucket.at = now;
    }
    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return 0;
    }
    return Math.ceil((cost - bucket.tokens) / rate);
  }

  /** How many clients are being tracked (for tests). */
  get size(): number {
    return this.#buckets.size;
  }

  /** Forgets buckets that have filled up again: nothing left to remember. */
  #sweep(now: number, rate: number): void {
    this.#lastSweep = now;
    for (const [key, bucket] of this.#buckets) {
      if (bucket.tokens + (now - bucket.at) * rate >= this.limit.burst) this.#buckets.delete(key);
    }
  }
}

/**
 * The client's address behind the host's proxy: the last X-Forwarded-For entry,
 * the one the proxy added. Earlier entries come from the client and can be
 * anything, so a limit keyed on them could be dodged with a new one each time.
 */
export function forwardedClient(header: string | null, direct: string): string {
  const last = header?.split(",").at(-1)?.trim();
  return last || direct;
}

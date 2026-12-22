import { expect, test } from "bun:test";
import { RateLimiter } from "../../server/rateLimit.ts";

test("a client gets its burst at once, then waits for the bucket to refill", () => {
  let now = 0;
  const limiter = new RateLimiter({ perMinute: 60, burst: 3 }, () => now);
  expect([limiter.take("a"), limiter.take("a"), limiter.take("a")]).toEqual([0, 0, 0]);
  // One a second: the fourth waits about a second.
  expect(limiter.take("a")).toBe(1000);
  now += 1000;
  expect(limiter.take("a")).toBe(0);
  expect(limiter.take("a")).toBeGreaterThan(0);
});

test("each client has its own limit", () => {
  const limiter = new RateLimiter({ perMinute: 60, burst: 1 }, () => 0);
  expect(limiter.take("a")).toBe(0);
  expect(limiter.take("a")).toBeGreaterThan(0);
  expect(limiter.take("b")).toBe(0);
});

test("clients whose bucket has refilled are forgotten: no addresses kept", () => {
  let now = 0;
  const limiter = new RateLimiter({ perMinute: 60, burst: 5 }, () => now);
  limiter.take("a");
  limiter.take("b");
  expect(limiter.size).toBe(2);
  now += 2 * 60_000;
  limiter.take("c");
  expect(limiter.size).toBe(1);
});

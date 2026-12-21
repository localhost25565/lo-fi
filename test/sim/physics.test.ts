import { describe, expect, test } from "bun:test";
import { itemData } from "../../src/content/items/index.ts";
import { makeItem } from "../../src/sim/build/item.ts";
import type { Item } from "../../src/sim/build/item.ts";
import { PhysicsWorld } from "../../src/sim/physics/physicsWorld.ts";

const DT = 1 / 60;

/** A 4 × 3 m room with the given items. */
function room(items: Item[], radius = 0): PhysicsWorld {
  const world = new PhysicsWorld();
  world.setBounds(2, 1.5, radius, 0);
  world.setItems(items);
  return world;
}

function steps(world: PhysicsWorld, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) world.step(DT);
}

const ball = (x = 0, z = 0, id = "b") => makeItem(id, itemData("dogBall"), x, z);

describe("physics", () => {
  test("a dropped ball bounces lower each time, then comes to rest on the floor", () => {
    const item = ball();
    const world = room([item]);
    const body = item.body!;
    body.push(0, 3, 0);
    let peaks = 0;
    let lastVy = body.vy;
    let highest = 0;
    const heights: number[] = [];
    for (let i = 0; i < 600; i++) {
      world.step(DT);
      highest = Math.max(highest, body.y);
      if (lastVy > 0 && body.vy <= 0) {
        peaks++;
        heights.push(body.y);
      }
      lastVy = body.vy;
    }
    expect(peaks).toBeGreaterThan(1);
    for (let i = 1; i < heights.length; i++) expect(heights[i]!).toBeLessThan(heights[i - 1]!);
    expect(body.asleep).toBe(true);
    expect(body.y).toBeCloseTo(body.radius, 5);
    expect(world.awake).toBe(false);
  });

  test("a rolling ball slows down, stops and stays inside the walls", () => {
    const item = ball(1.5, 0);
    const world = room([item]);
    item.body!.push(6, 0, 1);
    steps(world, 10);
    const body = item.body!;
    expect(body.asleep).toBe(true);
    expect(Math.abs(item.x) + body.radius).toBeLessThanOrEqual(2 + 1e-9);
    expect(Math.abs(item.z) + body.radius).toBeLessThanOrEqual(1.5 + 1e-9);
  });

  test("a ball in a round bowl stays inside it", () => {
    const item = ball(0.2, 0);
    const world = room([item], 0.5);
    item.body!.push(5, 0, 3);
    steps(world, 6);
    expect(Math.hypot(item.x, item.z) + item.body!.radius).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  test("a ball can't roll through furniture", () => {
    const house = makeItem("house", itemData("dogHouse"), 0, 0);
    const item = ball(-1.4, 0);
    const world = room([house, item]);
    item.body!.push(4, 0, 0);
    for (let i = 0; i < 400; i++) {
      world.step(DT);
      // Never inside the dog house's footprint.
      const half = house.data.size.w / 2 + item.body!.radius - 1e-6;
      expect(Math.abs(item.x) < half && Math.abs(item.z) < half).toBe(false);
    }
  });

  test("a pet walking into a ball pushes it along", () => {
    const item = ball(0, 0);
    const world = room([item]);
    for (let i = 0; i < 60; i++) {
      world.clearPushers();
      // A pet coming from the left at 1 m/s, right up against the ball.
      world.addPusher(-0.3 + i * DT, 0, 0.2, 1, 0);
      world.step(DT);
    }
    expect(item.x).toBeGreaterThan(0.2);
    expect(Math.abs(item.z)).toBeLessThan(0.01);
  });

  test("a moving ball knocks into a resting one", () => {
    const a = ball(-1, 0, "a");
    const b = ball(0, 0, "b");
    const world = room([a, b]);
    a.body!.push(3, 0, 0);
    steps(world, 3);
    expect(b.x).toBeGreaterThan(0.1);
    expect(b.x - a.x).toBeGreaterThanOrEqual(a.body!.radius * 2 - 1e-6);
  });

  test("a pushed swing swings back and forth, less each time, and settles", () => {
    const swing = makeItem("s", itemData("swing"), 0, 0);
    const world = room([swing]);
    const body = swing.body!;
    body.push(3, 0, 0);
    let crossings = 0;
    let last = body.angle;
    for (let i = 0; i < 60 * 20; i++) {
      world.step(DT);
      if (Math.sign(body.angle) !== Math.sign(last) && last !== 0) crossings++;
      last = body.angle;
    }
    expect(crossings).toBeGreaterThan(3);
    expect(body.asleep).toBe(true);
    expect(Math.abs(body.angle)).toBeLessThan(0.01);
  });

  test("is deterministic, and a saved ball carries on exactly where it was", () => {
    const run = (split: boolean) => {
      let item = ball(0.5, 0.2);
      let world = room([item]);
      item.body!.push(2, 2, -1.5);
      steps(world, 0.5);
      if (split) {
        // Save and load, as the game does.
        const json = JSON.parse(JSON.stringify(item.toJSON()));
        item = makeItem(json.id, itemData(json.item), json.x, json.z, json.t ?? 0);
        item.body!.restore(json.b);
        world = room([item]);
      }
      steps(world, 1);
      return [item.x, item.z, item.body!.y, item.body!.vx];
    };
    expect(run(true)).toEqual(run(false));
  });
});

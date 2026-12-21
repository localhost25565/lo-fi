import type { Item } from "../build/item.ts";
import { type Footprint, footprintOf } from "../build/placement.ts";
import { type Body, SLEEP_AFTER, SLEEP_SPEED } from "./body.ts";

/** Gravity, m/s². */
export const GRAVITY = 9.8;
/** Most pets that can push bodies in one habitat. */
export const MAX_PUSHERS = 16;
/** Below this, a bounce stops instead of hopping forever (m/s). */
const MIN_BOUNCE = 0.25;

/** The space bodies move in: a box (or a round bowl) with a floor. */
export type Bounds = {
  /** Half width (x) and half depth (z), in meters. */
  hw: number;
  hd: number;
  /** Above 0: round, with this radius (a bowl). */
  radius: number;
  floorY: number;
};

/**
 * A habitat's physics: our own small, deterministic engine. A fixed time step
 * (the simulation's), simple shapes only: balls roll, bounce off walls, items
 * and each other, and are pushed by pets; hinged toys rock and settle.
 * Sleeping bodies cost nothing. Allocates nothing while stepping.
 */
export class PhysicsWorld {
  readonly bounds: Bounds = { hw: 1, hd: 1, radius: 0, floorY: 0 };
  #balls: { item: Item; body: Body }[] = [];
  #hinges: Body[] = [];
  /** Footprints of the still items balls bounce off, and their heights. */
  #statics: Footprint[] = [];
  #heights: number[] = [];
  /** Pets that push: x, z, radius, vx, vz for each. */
  readonly #pushers = new Float64Array(MAX_PUSHERS * 5);
  #pusherCount = 0;

  /** Sets the walls and floor. */
  setBounds(hw: number, hd: number, radius: number, floorY: number): void {
    const b = this.bounds;
    b.hw = hw;
    b.hd = hd;
    b.radius = radius;
    b.floorY = floorY;
  }

  /** Takes the habitat's items: which have bodies, and which still ones balls bounce off. */
  setItems(items: readonly Item[]): void {
    this.#balls = [];
    this.#hinges = [];
    this.#statics = [];
    this.#heights = [];
    for (const item of items) {
      const body = item.body;
      if (body?.spec.type === "ball") this.#balls.push({ item, body });
      else if (body) this.#hinges.push(body);
      else if (item.data.zone === "floor") {
        this.#statics.push(footprintOf(item.data, item.x, item.z, item.turn));
        this.#heights.push(item.data.size.h);
      }
    }
  }

  get hasBodies(): boolean {
    return this.#balls.length + this.#hinges.length > 0;
  }

  /** True while any body is moving. */
  get awake(): boolean {
    for (const { body } of this.#balls) if (!body.asleep) return true;
    for (const body of this.#hinges) if (!body.asleep) return true;
    return false;
  }

  clearPushers(): void {
    this.#pusherCount = 0;
  }

  /** A pet that pushes balls it walks into, this step. */
  addPusher(x: number, z: number, radius: number, vx: number, vz: number): void {
    if (this.#pusherCount >= MAX_PUSHERS) return;
    const p = this.#pushers;
    const i = this.#pusherCount++ * 5;
    p[i] = x;
    p[i + 1] = z;
    p[i + 2] = radius;
    p[i + 3] = vx;
    p[i + 4] = vz;
  }

  /** Advances every awake body by one fixed step of `dt` seconds. */
  step(dt: number): void {
    const balls = this.#balls;
    for (const { body } of balls) {
      body.px = body.x;
      body.py = body.y;
      body.pz = body.z;
      if (body.unsettled) {
        body.y = body.py = this.bounds.floorY + body.radius;
        body.unsettled = false;
      }
    }
    for (let i = 0; i < balls.length; i++) {
      const entry = balls[i] as { item: Item; body: Body };
      const body = entry.body;
      this.#push(body);
      if (body.asleep) continue;
      this.#integrate(body, dt);
      for (let j = 0; j < balls.length; j++) {
        const other = (balls[j] as { body: Body }).body;
        // Awake pairs meet once (from the first); a sleeping ball is hit by any awake one.
        if (j === i || (j < i && !other.asleep)) continue;
        this.#collideBalls(body, other);
      }
      this.#collideStatics(body);
      this.#collideWalls(body);
      this.#settle(body, dt);
      entry.item.x = body.x;
      entry.item.z = body.z;
    }
    for (const body of this.#hinges) this.#swing(body, dt);
  }

  #integrate(body: Body, dt: number): void {
    if (body.spec.type !== "ball") return;
    const floor = this.bounds.floorY + body.radius;
    body.vy -= GRAVITY * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.z += body.vz * dt;
    if (body.y <= floor) {
      body.y = floor;
      body.vy = body.vy < -MIN_BOUNCE ? -body.vy * body.spec.bounce : 0;
    }
    // Rolling on the floor slows it down.
    if (body.y <= floor + 1e-6) {
      const speed = Math.hypot(body.vx, body.vz);
      if (speed > 0) {
        const slower = Math.max(0, speed - body.spec.roll * dt) / speed;
        body.vx *= slower;
        body.vz *= slower;
      }
    }
  }

  /** Pets walking into a ball push it ahead of them (they're far heavier). */
  #push(body: Body): void {
    if (body.y - body.radius > this.bounds.floorY + 0.3) return;
    const p = this.#pushers;
    for (let k = 0; k < this.#pusherCount; k++) {
      const i = k * 5;
      const dx = body.x - (p[i] as number);
      const dz = body.z - (p[i + 1] as number);
      const reach = (p[i + 2] as number) + body.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq >= reach * reach) continue;
      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-9 ? dx / dist : 1;
      const nz = dist > 1e-9 ? dz / dist : 0;
      body.x += nx * (reach - dist);
      body.z += nz * (reach - dist);
      const pvx = p[i + 3] as number;
      const pvz = p[i + 4] as number;
      const relative = (body.vx - pvx) * nx + (body.vz - pvz) * nz;
      if (relative < 0) {
        const kick = (1 + (body.spec.type === "ball" ? body.spec.bounce : 0)) * -relative;
        body.vx += kick * nx;
        body.vz += kick * nz;
        body.asleep = false;
        body.still = 0;
      }
    }
  }

  #collideBalls(a: Body, b: Body): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const reach = a.radius + b.radius;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= reach * reach || distSq < 1e-12) return;
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const overlap = (reach - dist) / 2;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    a.z -= nz * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    b.z += nz * overlap;
    const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
    if (relative >= 0) return;
    // Equal masses: each takes half the change.
    const impulse = -relative * 0.5 * (1 + Math.min(bounceOf(a), bounceOf(b)));
    a.vx -= impulse * nx;
    a.vy -= impulse * ny;
    a.vz -= impulse * nz;
    b.vx += impulse * nx;
    b.vy += impulse * ny;
    b.vz += impulse * nz;
    b.asleep = false;
    b.still = 0;
  }

  /** Bounces off still items (their footprints, as tall as they are). */
  #collideStatics(body: Body): void {
    const r = body.radius;
    const bounce = bounceOf(body);
    for (let i = 0; i < this.#statics.length; i++) {
      const shape = this.#statics[i] as Footprint;
      if (body.y - r > this.bounds.floorY + (this.#heights[i] as number)) continue;
      let nx: number;
      let nz: number;
      let depth: number;
      if (shape.round) {
        const dx = body.x - shape.x;
        const dz = body.z - shape.z;
        const dist = Math.hypot(dx, dz);
        depth = shape.r + r - dist;
        if (depth <= 0) continue;
        nx = dist > 1e-9 ? dx / dist : 1;
        nz = dist > 1e-9 ? dz / dist : 0;
      } else {
        // Nearest point on the box to the ball's center.
        const cx = Math.max(shape.x - shape.hw, Math.min(body.x, shape.x + shape.hw));
        const cz = Math.max(shape.z - shape.hd, Math.min(body.z, shape.z + shape.hd));
        const dx = body.x - cx;
        const dz = body.z - cz;
        const dist = Math.hypot(dx, dz);
        if (dist > 1e-9) {
          depth = r - dist;
          if (depth <= 0) continue;
          nx = dx / dist;
          nz = dz / dist;
        } else {
          // Center inside the box: out through the nearest side.
          const left = body.x - (shape.x - shape.hw);
          const right = shape.x + shape.hw - body.x;
          const back = body.z - (shape.z - shape.hd);
          const front = shape.z + shape.hd - body.z;
          const least = Math.min(left, right, back, front);
          nx = least === left ? -1 : least === right ? 1 : 0;
          nz = nx !== 0 ? 0 : least === back ? -1 : 1;
          depth = least + r;
        }
      }
      body.x += nx * depth;
      body.z += nz * depth;
      const vn = body.vx * nx + body.vz * nz;
      if (vn < 0) {
        body.vx -= (1 + bounce) * vn * nx;
        body.vz -= (1 + bounce) * vn * nz;
      }
    }
  }

  #collideWalls(body: Body): void {
    const { hw, hd, radius } = this.bounds;
    const r = body.radius;
    const bounce = bounceOf(body);
    if (radius > 0) {
      const limit = radius - r;
      const dist = Math.hypot(body.x, body.z);
      if (dist > limit && dist > 1e-9) {
        const nx = body.x / dist;
        const nz = body.z / dist;
        body.x = nx * limit;
        body.z = nz * limit;
        const vn = body.vx * nx + body.vz * nz;
        if (vn > 0) {
          body.vx -= (1 + bounce) * vn * nx;
          body.vz -= (1 + bounce) * vn * nz;
        }
      }
      return;
    }
    if (body.x < -hw + r) {
      body.x = -hw + r;
      if (body.vx < 0) body.vx = -body.vx * bounce;
    } else if (body.x > hw - r) {
      body.x = hw - r;
      if (body.vx > 0) body.vx = -body.vx * bounce;
    }
    if (body.z < -hd + r) {
      body.z = -hd + r;
      if (body.vz < 0) body.vz = -body.vz * bounce;
    } else if (body.z > hd - r) {
      body.z = hd - r;
      if (body.vz > 0) body.vz = -body.vz * bounce;
    }
  }

  #settle(body: Body, dt: number): void {
    const resting = body.y <= this.bounds.floorY + body.radius + 1e-6;
    const speed = Math.hypot(body.vx, body.vy, body.vz);
    if (resting && speed < SLEEP_SPEED) {
      body.still += dt;
      if (body.still >= SLEEP_AFTER) {
        body.vx = body.vy = body.vz = 0;
        body.asleep = true;
      }
    } else {
      body.still = 0;
    }
  }

  /** A pendulum: gravity pulls it back to hanging straight down, damping calms it. */
  #swing(body: Body, dt: number): void {
    body.prevAngle = body.angle;
    if (body.asleep || body.spec.type !== "hinge") return;
    const { length, damping } = body.spec;
    body.omega += (-(GRAVITY / length) * Math.sin(body.angle) - damping * body.omega) * dt;
    body.angle += body.omega * dt;
    if (Math.abs(body.omega) < SLEEP_SPEED && Math.abs(body.angle) < 0.01) {
      body.still += dt;
      if (body.still >= SLEEP_AFTER) {
        body.angle = body.omega = 0;
        body.asleep = true;
      }
    } else {
      body.still = 0;
    }
  }
}

function bounceOf(body: Body): number {
  return body.spec.type === "ball" ? body.spec.bounce : 0;
}

import { MathUtils, PerspectiveCamera, Vector3 } from "three";

export type OrbitLimits = {
  minDistance: number;
  maxDistance: number;
  /** Lowest and highest angle above the ground, in radians. */
  minPitch: number;
  maxPitch: number;
};

const DEFAULT_LIMITS: OrbitLimits = {
  minDistance: 4,
  maxDistance: 22,
  minPitch: 0.12,
  maxPitch: 1.35,
};

/** How quickly the camera catches up with where the player moved it (per second). */
const EASE = 12;

/**
 * A camera that orbits a point: drag to turn, pinch or scroll to zoom. Input sets
 * goals; the camera eases toward them every frame, so motion is smooth and can be
 * interrupted at any time.
 */
export class OrbitCamera {
  readonly camera: PerspectiveCamera;
  #target = new Vector3(0, 0.8, 0);
  #limits: OrbitLimits;
  #yaw = 0.6;
  #pitch = 0.5;
  #distance = 12;
  #goalYaw = this.#yaw;
  #goalPitch = this.#pitch;
  #goalDistance = this.#distance;

  constructor(limits: OrbitLimits = DEFAULT_LIMITS) {
    this.#limits = limits;
    this.camera = new PerspectiveCamera(45, 1, 0.1, 100);
    this.#apply();
  }

  /** Turns the camera. `dx` and `dy` are fractions of the screen height dragged. */
  orbit(dx: number, dy: number): void {
    this.#goalYaw -= dx * Math.PI;
    this.#goalPitch = MathUtils.clamp(
      this.#goalPitch + dy * Math.PI * 0.5,
      this.#limits.minPitch,
      this.#limits.maxPitch,
    );
  }

  /** Zooms by a factor: above 1 moves away, below 1 moves closer. */
  zoom(factor: number): void {
    if (!(factor > 0) || !Number.isFinite(factor)) return;
    this.#goalDistance = MathUtils.clamp(
      this.#goalDistance * factor,
      this.#limits.minDistance,
      this.#limits.maxDistance,
    );
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    // Portrait phones: widen the view so the scene still fits across.
    this.camera.fov = aspect < 1 ? 45 + (1 - aspect) * 25 : 45;
    this.camera.updateProjectionMatrix();
  }

  /** Eases toward the goals. `dt` is real seconds since the last frame. */
  update(dt: number): void {
    const t = 1 - Math.exp(-EASE * dt);
    this.#yaw += (this.#goalYaw - this.#yaw) * t;
    this.#pitch += (this.#goalPitch - this.#pitch) * t;
    this.#distance += (this.#goalDistance - this.#distance) * t;
    this.#apply();
  }

  #apply(): void {
    const horizontal = Math.cos(this.#pitch) * this.#distance;
    this.camera.position.set(
      this.#target.x + Math.sin(this.#yaw) * horizontal,
      this.#target.y + Math.sin(this.#pitch) * this.#distance,
      this.#target.z + Math.cos(this.#yaw) * horizontal,
    );
    this.camera.lookAt(this.#target);
  }
}

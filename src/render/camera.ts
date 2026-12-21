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
  #goalTarget = new Vector3(0, 0.8, 0);
  /** How far past the farthest zoom the player has pinched (for "pinch out to go back"). */
  #overZoom = 0;
  /** Called when the player keeps pinching out past the farthest zoom. */
  onZoomOut: (() => void) | null = null;
  /** True: jump to goals instead of easing (reduce motion). */
  instant = false;
  #limits: OrbitLimits;
  #yaw = 0.35;
  #pitch = 0.42;
  #distance = 12;
  #goalYaw = this.#yaw;
  #goalPitch = this.#pitch;
  #goalDistance = this.#distance;
  #framedDistance = this.#distance;
  /** Width (display units) the framed subject needs to fit across the screen; 0 for none. */
  #fitWidth = 0;
  /** Portrait phones may crop the framed width's sides a little (habitats), or must fit all of it (the map). */
  #cropPortrait = true;

  constructor(limits: OrbitLimits = DEFAULT_LIMITS) {
    this.#limits = limits;
    this.camera = new PerspectiveCamera(45, 1, 0.1, 100);
    this.#apply();
  }

  /**
   * Frames a new subject: where to look and how far away, with new zoom
   * limits. `instant` jumps there; otherwise the camera eases over.
   */
  frame(
    target: Vector3,
    distance: number,
    minDistance: number,
    maxDistance: number,
    instant = false,
    fitWidth = 0,
    pitch?: number,
    cropPortrait = true,
  ): void {
    this.#cropPortrait = cropPortrait;
    this.#goalTarget.copy(target);
    if (instant) this.#target.copy(target);
    if (pitch !== undefined) this.#goalPitch = pitch;
    this.#overZoom = 0;
    this.#limits = { ...this.#limits, minDistance, maxDistance };
    this.#framedDistance = distance;
    this.#fitWidth = fitWidth;
    this.#goalDistance = MathUtils.clamp(this.#fitted(distance), minDistance, maxDistance);
    if (instant) {
      this.#distance = this.#goalDistance;
      this.#yaw = this.#goalYaw;
      this.#pitch = this.#goalPitch;
    }
    this.#apply();
  }

  /**
   * Follows a moving subject (a pet the player plays as): the target, distance
   * and pitch become goals the camera springs toward, and it swings round
   * toward `behind` (a yaw) at `turnRate` per second.
   */
  follow(
    target: Vector3,
    distance: number,
    pitch: number,
    behind: number,
    turnRate: number,
    dt: number,
  ): void {
    this.#goalTarget.copy(target);
    this.#goalDistance = MathUtils.clamp(
      distance,
      this.#limits.minDistance,
      this.#limits.maxDistance,
    );
    this.#goalPitch = pitch;
    this.#fitWidth = 0;
    let turn = behind - this.#goalYaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.#goalYaw += turn * Math.min(1, turnRate * dt);
  }

  /** The angle it looks from around its target (radians; 0 looks from +z). */
  get yaw(): number {
    return this.#yaw;
  }

  /** Turns to look from an angle around the target (radians; 0 looks from +z). */
  setYaw(yaw: number, instant = false): void {
    // The nearest way round, however far the player has turned before.
    const turns = Math.round((this.#yaw - yaw) / (Math.PI * 2));
    this.#goalYaw = yaw + turns * Math.PI * 2;
    if (instant) this.#yaw = this.#goalYaw;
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
    // Pinching out at the farthest zoom: after a little more, go back (to the home map).
    if (factor > 1 && this.#goalDistance >= this.#limits.maxDistance - 1e-6) {
      this.#overZoom += Math.log(factor);
      if (this.#overZoom > 0.25 && this.onZoomOut) {
        this.#overZoom = 0;
        this.onZoomOut();
        return;
      }
    } else if (factor < 1) {
      this.#overZoom = 0;
    }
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
    if (this.#fitWidth > 0) {
      this.#goalDistance = MathUtils.clamp(
        this.#fitted(this.#framedDistance),
        this.#limits.minDistance,
        this.#limits.maxDistance,
      );
    }
  }

  /** At least far enough back for the framed width to fit across the screen (portrait phones). */
  #fitted(distance: number): number {
    if (this.#fitWidth <= 0) return distance;
    const vertical = MathUtils.degToRad(this.camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    // Portrait phones crop the sides a little rather than shrink the pets to fit everything.
    const share = this.camera.aspect < 1 && this.#cropPortrait ? 0.34 : 0.55;
    return Math.max(distance, (this.#fitWidth * share) / Math.tan(horizontal / 2));
  }

  /** Eases toward the goals. `dt` is real seconds since the last frame. */
  update(dt: number): void {
    const t = this.instant ? 1 : 1 - Math.exp(-EASE * dt);
    this.#target.lerp(this.#goalTarget, t);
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

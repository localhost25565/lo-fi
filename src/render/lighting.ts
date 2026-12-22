import {
  Color,
  DataTexture,
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  type Scene,
  Vector3,
} from "three";
import { setRimLight } from "./materials.ts";
import { palette } from "./palette.ts";
import type { QualitySettings } from "./quality.ts";

const daySky = new Color(palette.skyTop);
const dayHorizon = new Color(palette.skyHorizon);
const duskSky = new Color(palette.skyDusk);
const nightSky = new Color(palette.skyNight);
const nightHorizon = new Color(palette.skyNightHorizon);
const dayGround = new Color(palette.groundBounce);
const nightGround = new Color(palette.groundNight);
const sunColor = new Color(palette.sunlight);
const moonColor = new Color(palette.moonlight);
const lampColor = new Color(palette.peach);
const fillDay = new Color(palette.fillLight);

/** Rows in the sky gradient texture. */
const ROWS = 64;

/**
 * The light every view shares, like a soft studio under an open sky:
 *
 * - a sky-and-ground light, kept low so forms read and colors stay rich;
 * - one warm main light from high and to the side, the only shadow caster,
 *   with soft-edged shadows;
 * - a faint cool fill from the other side (no shadow), so the shadow side
 *   never goes muddy;
 * - a sky gradient behind everything: deeper blue overhead, a pale warm
 *   horizon by day; calm blue at night.
 *
 * Follows the day: warm by day, a blush at dusk and dawn, calm and blue at
 * night, with a warm lamp glow indoors.
 */
export class Lighting {
  readonly sun: DirectionalLight;
  readonly #hemi: HemisphereLight;
  readonly #fill: DirectionalLight;
  readonly #sky: DataTexture;
  readonly #top = new Color();
  readonly #horizon = new Color();
  readonly #mixed = new Color();
  #daylight = -1;
  #indoor = false;

  constructor(scene: Scene, quality: QualitySettings) {
    this.#hemi = new HemisphereLight(palette.skyTop, palette.groundBounce, 0.85);
    scene.add(this.#hemi);

    const sun = new DirectionalLight(palette.sunlight, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.radius = quality.shadowRadius;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    scene.add(sun, sun.target);
    this.sun = sun;

    this.#fill = new DirectionalLight(palette.fillLight, 0.55);
    scene.add(this.#fill, this.#fill.target);

    this.#sky = new DataTexture(new Uint8Array(ROWS * 4), 1, ROWS, RGBAFormat);
    this.#sky.colorSpace = SRGBColorSpace;
    this.#sky.magFilter = LinearFilter;
    this.#sky.minFilter = LinearFilter;
    scene.background = this.#sky;
    this.setDaylight(1, false);
  }

  /** Changes the shadow map's size and softness for a new graphics setting. */
  setQuality(quality: QualitySettings): void {
    const shadow = this.sun.shadow;
    shadow.radius = quality.shadowRadius;
    if (shadow.mapSize.x !== quality.shadowMapSize) {
      shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
  }

  /** Aims the lights at `target`, with shadows covering `extent` meters around it. */
  aim(target: Vector3, extent: number): void {
    const camera = this.sun.shadow.camera;
    camera.left = -extent;
    camera.right = extent;
    camera.top = extent;
    camera.bottom = -extent;
    camera.updateProjectionMatrix();
    this.sun.target.position.copy(target);
    // High and to the side, a little in front: soft modelling, short shadows.
    this.sun.position.set(target.x + 6, target.y + 12, target.z + 7);
    this.#fill.target.position.copy(target);
    this.#fill.position.set(target.x - 8, target.y + 4, target.z + 3);
    this.sun.target.updateMatrixWorld();
    this.#fill.target.updateMatrixWorld();
  }

  /** Sets the light for the time of day: `daylight` 0 (night) to 1 (day). */
  setDaylight(daylight: number, indoor: boolean): void {
    if (Math.abs(daylight - this.#daylight) < 0.002 && indoor === this.#indoor) return;
    this.#daylight = daylight;
    this.#indoor = indoor;
    // Dusk and dawn blush warm between day and night.
    const twilight = 1 - Math.abs(daylight * 2 - 1);
    this.#top.lerpColors(nightSky, daySky, daylight);
    this.#horizon.lerpColors(nightHorizon, dayHorizon, daylight).lerp(duskSky, twilight * 0.6);
    this.#paintSky();

    this.#hemi.color.copy(this.#top).lerp(this.#horizon, 0.35);
    this.#hemi.groundColor.lerpColors(nightGround, dayGround, daylight);
    this.sun.color.lerpColors(moonColor, sunColor, daylight).lerp(duskSky, twilight * 0.3);
    this.#fill.color.lerpColors(moonColor, fillDay, daylight);
    // Night stays readable: dimmer and bluer, never black. Indoors, lamps keep it warmer.
    const lamp = indoor ? 1 - daylight : 0;
    this.#hemi.intensity = 0.6 + 0.25 * daylight + 0.35 * lamp;
    this.sun.intensity = 0.7 + 1.9 * daylight;
    this.#fill.intensity = 0.25 + 0.3 * daylight;
    if (lamp > 0) this.#hemi.color.lerp(lampColor, 0.35 * lamp);
    setRimLight(daylight);
  }

  #paintSky(): void {
    const data = this.#sky.image.data as Uint8Array;
    for (let row = 0; row < ROWS; row++) {
      // Row 0 is the bottom of the screen: horizon below, deepening overhead.
      const t = row / (ROWS - 1);
      this.#mixed.lerpColors(this.#horizon, this.#top, Math.min(1, t * t * (3 - 2 * t) * 1.1));
      const rgb = this.#mixed.getHex(SRGBColorSpace);
      data[row * 4] = (rgb >> 16) & 255;
      data[row * 4 + 1] = (rgb >> 8) & 255;
      data[row * 4 + 2] = rgb & 255;
      data[row * 4 + 3] = 255;
    }
    this.#sky.needsUpdate = true;
  }
}

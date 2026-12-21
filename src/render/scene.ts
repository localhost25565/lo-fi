import { Color, DirectionalLight, HemisphereLight, Scene } from "three";
import { setRimLight } from "./materials.ts";
import { palette } from "./palette.ts";
import type { QualitySettings } from "./quality.ts";
import type { Group } from "three";
import type { Framing } from "./views/habitatView.ts";

/** Anything the scene can show: a habitat in full detail, or the home map. */
export type SceneView = {
  readonly root: Group;
  readonly framing: Framing;
  readonly indoor: boolean;
};

const daySky = new Color(palette.skyDay);
const duskSky = new Color(palette.skyDusk);
const nightSky = new Color(palette.skyNight);
const dayGround = new Color(palette.groundBounce);
const nightGround = new Color(palette.groundNight);
const sunColor = new Color(palette.sunlight);
const moonColor = new Color(palette.moonlight);
const lampColor = new Color(palette.peach);

/**
 * The scene: soft light from above (a sky-and-ground light plus one soft main
 * light that casts the one shadow), following the day and night: warm by day,
 * calm and blue at night, with a warm lamp glow indoors.
 */
export class GameScene {
  readonly scene = new Scene();
  #hemi: HemisphereLight;
  #sun: DirectionalLight;
  #view: SceneView | null = null;
  #background = new Color(palette.skyDay);

  constructor(quality: QualitySettings) {
    this.scene.background = this.#background;
    this.#hemi = new HemisphereLight(palette.skyDay, palette.groundBounce, 1.6);
    this.scene.add(this.#hemi);

    const sun = new DirectionalLight(palette.sunlight, 2.2);
    sun.position.set(6, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.radius = quality.shadowRadius;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.#sun = sun;
  }

  /** Changes the shadow map's size and softness for a new graphics setting. */
  setQuality(quality: QualitySettings): void {
    const shadow = this.#sun.shadow;
    shadow.radius = quality.shadowRadius;
    if (shadow.mapSize.x !== quality.shadowMapSize) {
      shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
  }

  get view(): SceneView | null {
    return this.#view;
  }

  /** Shows a view (the previous one is removed, not disposed). */
  show(view: SceneView): void {
    if (this.#view) this.scene.remove(this.#view.root);
    this.#view = view;
    this.scene.add(view.root);
    const { target, shadowExtent } = view.framing;
    const camera = this.#sun.shadow.camera;
    camera.left = -shadowExtent;
    camera.right = shadowExtent;
    camera.top = shadowExtent;
    camera.bottom = -shadowExtent;
    camera.updateProjectionMatrix();
    this.#sun.target.position.copy(target);
    this.#sun.position.set(target.x + 6, target.y + 12, target.z + 7);
  }

  /** Sets the light for the time of day: `daylight` 0 (night) to 1 (day). */
  setDaylight(daylight: number): void {
    const indoor = this.#view?.indoor ?? false;
    // Dusk and dawn blush warm between day and night.
    const twilight = 1 - Math.abs(daylight * 2 - 1);
    this.#background.lerpColors(nightSky, daySky, daylight).lerp(duskSky, twilight * 0.45);
    this.#hemi.color.copy(this.#background);
    this.#hemi.groundColor.lerpColors(nightGround, dayGround, daylight);
    this.#sun.color.lerpColors(moonColor, sunColor, daylight);
    // Night stays readable: dimmer and bluer, never black. Indoors, lamps keep it warmer.
    const lamp = indoor ? 1 - daylight : 0;
    this.#hemi.intensity = 0.95 + 0.65 * daylight + 0.35 * lamp;
    this.#sun.intensity = 0.6 + 1.6 * daylight;
    if (lamp > 0) this.#hemi.color.lerp(lampColor, 0.35 * lamp);
    setRimLight(daylight);
  }
}

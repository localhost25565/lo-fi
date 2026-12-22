import { Scene } from "three";
import { Lighting } from "./lighting.ts";
import type { QualitySettings } from "./quality.ts";
import type { Group } from "three";
import type { Framing } from "./views/habitatView.ts";

/** Anything the scene can show: a habitat in full detail, or the home map. */
export type SceneView = {
  readonly root: Group;
  readonly framing: Framing;
  readonly indoor: boolean;
};

/**
 * The scene: the shared studio-and-sky light (render/lighting.ts), following
 * the day and night, and the view being shown.
 */
export class GameScene {
  readonly scene = new Scene();
  readonly #lighting: Lighting;
  #view: SceneView | null = null;

  constructor(quality: QualitySettings) {
    this.#lighting = new Lighting(this.scene, quality);
  }

  /** Changes the shadow map's size and softness for a new graphics setting. */
  setQuality(quality: QualitySettings): void {
    this.#lighting.setQuality(quality);
  }

  get view(): SceneView | null {
    return this.#view;
  }

  /** Shows a view (the previous one is removed, not disposed). */
  show(view: SceneView): void {
    if (this.#view) this.scene.remove(this.#view.root);
    this.#view = view;
    this.scene.add(view.root);
    this.#lighting.aim(view.framing.target, view.framing.shadowExtent);
  }

  /** Takes the view away, leaving only the sky. */
  clear(): void {
    if (this.#view) this.scene.remove(this.#view.root);
    this.#view = null;
  }

  /** Sets the light for the time of day: `daylight` 0 (night) to 1 (day). */
  setDaylight(daylight: number): void {
    this.#lighting.setDaylight(daylight, this.#view?.indoor ?? false);
  }
}

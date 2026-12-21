import {
  type Camera,
  NeutralToneMapping,
  PCFShadowMap,
  PCFSoftShadowMap,
  type Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import type { QualitySettings } from "./quality.ts";

/** What the dev overlay shows each frame (from `renderer.info`). */
export type RenderStats = { calls: number; triangles: number };

/**
 * The WebGL renderer, set up from the graphics settings: pixel ratio cap,
 * antialiasing and one soft shadow map that is redrawn only when something moves.
 */
export class GameRenderer {
  #renderer: WebGLRenderer;
  #quality: QualitySettings;
  #stats: RenderStats = { calls: 0, triangles: 0 };

  constructor(canvas: HTMLCanvasElement, quality: QualitySettings) {
    this.#quality = quality;
    this.#renderer = new WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      powerPreference: "high-performance",
    });
    this.#renderer.outputColorSpace = SRGBColorSpace;
    // Soft light: a gentle tone curve rolls highlights off instead of clipping them (no extra pass).
    this.#renderer.toneMapping = NeutralToneMapping;
    this.#renderer.toneMappingExposure = 1.05;
    this.#renderer.shadowMap.enabled = true;
    // Softer shadow edges above low (a few more texture reads per pixel).
    this.#renderer.shadowMap.type = quality.detail > 0 ? PCFSoftShadowMap : PCFShadowMap;
    // Redraw the shadow map only when asked (see shadowsChanged).
    this.#renderer.shadowMap.autoUpdate = false;
    this.#renderer.shadowMap.needsUpdate = true;
  }

  get quality(): QualitySettings {
    return this.#quality;
  }

  /** Sizes the drawing buffer in CSS pixels, with the pixel ratio capped by quality. */
  resize(width: number, height: number, devicePixelRatio: number): void {
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, this.#quality.maxPixelRatio));
    this.#renderer.setSize(width, height, false);
  }

  /** Call when something that casts a shadow moved since the last frame. */
  shadowsChanged(): void {
    this.#renderer.shadowMap.needsUpdate = true;
  }

  /** Compiles every shader in the scene up front, so nothing hitches when first drawn. */
  compile(scene: Scene, camera: Camera): void {
    this.#renderer.compile(scene, camera);
  }

  render(scene: Scene, camera: Camera): void {
    this.#renderer.render(scene, camera);
    this.#stats.calls = this.#renderer.info.render.calls;
    this.#stats.triangles = this.#renderer.info.render.triangles;
  }

  /** Draw calls and triangles of the last frame. The same object every time. */
  get stats(): Readonly<RenderStats> {
    return this.#stats;
  }

  dispose(): void {
    this.#renderer.dispose();
  }
}

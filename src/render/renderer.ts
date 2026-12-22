import {
  type Camera,
  NeutralToneMapping,
  PCFShadowMap,
  type Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import type { QualitySettings } from "./quality.ts";

/** What the dev overlay shows each frame (from `renderer.info`). */
export type RenderStats = { calls: number; triangles: number; resolution: number };

/** Frames slower than this (ms) count as missing 60 fps (with a little room for timer noise). */
const SLOW_MS = 19;
/** Frames this fast leave room to sharpen the picture again. */
const FAST_MS = 17.4;
/** Lowest render resolution, as a share of the setting's pixel ratio. */
const MIN_SCALE = 0.6;
/** How many frames each check of the frame time covers (about a second). */
const WINDOW = 60;

/**
 * The WebGL renderer, set up from the graphics settings: pixel ratio cap,
 * antialiasing and one soft shadow map that is redrawn only when something moves.
 *
 * **Dynamic resolution:** it watches the frame time; if frames get slow, it
 * draws at a slightly lower resolution before anything drops, and sharpens
 * again once there's room. If even the lowest resolution can't hold 60 fps
 * for a while, `onStruggle` is called (the game then steps the setting down).
 */
export class GameRenderer {
  #renderer: WebGLRenderer;
  #quality: QualitySettings;
  #startedAntialias: boolean;
  #stats: RenderStats = { calls: 0, triangles: 0, resolution: 1 };
  #width = 1;
  #height = 1;
  #devicePixelRatio = 1;
  #scale = 1;
  #frames = 0;
  #frameTotal = 0;
  #fastWindows = 0;
  #struggleWindows = 0;
  /** Called once when the lowest resolution still can't hold 60 fps. */
  onStruggle: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, quality: QualitySettings) {
    this.#quality = quality;
    this.#startedAntialias = quality.antialias;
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
    this.#applyShadowType();
    // Redraw the shadow map only when asked (see shadowsChanged).
    this.#renderer.shadowMap.autoUpdate = false;
    this.#renderer.shadowMap.needsUpdate = true;
  }

  /** Whether edges are smoothed: fixed for the life of the drawing context. */
  get startedAntialias(): boolean {
    return this.#startedAntialias;
  }

  get quality(): QualitySettings {
    return this.#quality;
  }

  /**
   * Changes the graphics setting while playing: resolution and shadow softness
   * at once. Antialiasing can only change when the game starts again.
   */
  setQuality(quality: QualitySettings): void {
    this.#quality = quality;
    this.#scale = 1;
    this.#fastWindows = 0;
    this.#struggleWindows = 0;
    this.#applyShadowType();
    this.#applySize();
  }

  /** Soft-edged shadows (the softness is the light's shadow radius). */
  #applyShadowType(): void {
    // three.js now softens PCF shadows by the light's shadow radius (set per quality).
    const type = PCFShadowMap;
    if (this.#renderer.shadowMap.type !== type) {
      this.#renderer.shadowMap.type = type;
      this.#renderer.shadowMap.needsUpdate = true;
    }
  }

  /** Sizes the drawing buffer in CSS pixels, with the pixel ratio capped by quality. */
  resize(width: number, height: number, devicePixelRatio: number): void {
    this.#width = width;
    this.#height = height;
    this.#devicePixelRatio = devicePixelRatio;
    this.#applySize();
  }

  #applySize(): void {
    const ratio = Math.min(this.#devicePixelRatio, this.#quality.maxPixelRatio) * this.#scale;
    this.#renderer.setPixelRatio(ratio);
    this.#renderer.setSize(this.#width, this.#height, false);
    this.#stats.resolution = this.#scale;
  }

  /**
   * Feeds the time since the last frame (ms) to dynamic resolution. Pauses
   * (a hidden tab, a long load) are ignored.
   */
  frameTime(ms: number): void {
    if (!(ms > 0) || ms > 100) return;
    this.#frames++;
    this.#frameTotal += ms;
    if (this.#frames < WINDOW) return;
    const average = this.#frameTotal / this.#frames;
    this.#frames = 0;
    this.#frameTotal = 0;
    if (average > SLOW_MS) {
      this.#fastWindows = 0;
      if (this.#scale > MIN_SCALE) {
        this.#scale = Math.max(MIN_SCALE, this.#scale - 0.1);
        this.#applySize();
      } else if (++this.#struggleWindows === 8) {
        this.onStruggle?.();
      }
    } else {
      this.#struggleWindows = 0;
      // Sharpen slowly (three fast seconds per step), so it doesn't see-saw.
      if (average < FAST_MS && this.#scale < 1 && ++this.#fastWindows >= 3) {
        this.#fastWindows = 0;
        this.#scale = Math.min(1, this.#scale + 0.05);
        this.#applySize();
      }
    }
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

  /** Draw calls and triangles of the last frame, and the resolution scale. The same object every time. */
  get stats(): Readonly<RenderStats> {
    return this.#stats;
  }

  dispose(): void {
    this.#renderer.dispose();
  }
}

import type { RenderStats } from "../render/renderer.ts";

/** How often the numbers refresh, in milliseconds (refreshing every frame is noise). */
const REFRESH_MS = 500;

const STYLE = [
  "position: fixed",
  "top: calc(env(safe-area-inset-top) + 62px)",
  "left: calc(env(safe-area-inset-left) + 8px)",
  "padding: 6px 8px",
  "border-radius: 8px",
  "background: rgb(0 0 0 / 0.55)",
  "color: #fff",
  "font: 10px/1.35 ui-monospace, Menlo, Consolas, monospace",
  "white-space: pre",
  "pointer-events: none",
].join(";");

type ChromeMemory = { usedJSHeapSize: number };

/**
 * Dev-only overlay: fps, frame time, draw calls, triangles and (where the
 * browser reports it) memory. Only in dev builds; the backquote key (`) toggles it.
 */
export class DevOverlay {
  #element: HTMLElement;
  #text: Text;
  #frames = 0;
  #frameTimeTotal = 0;
  #worstFrame = 0;
  #split = { sim: 0, scene: 0, draw: 0 };
  #since = -1;
  #label: string;

  constructor(parent: HTMLElement, label: string) {
    this.#label = label;
    this.#element = document.createElement("div");
    this.#element.className = "dev-overlay";
    // Styled here, not in the stylesheet, so production CSS carries none of it.
    this.#element.style.cssText = STYLE;
    this.#element.setAttribute("aria-hidden", "true");
    this.#text = document.createTextNode("");
    this.#element.append(this.#text);
    parent.append(this.#element);
    window.addEventListener("keydown", (event) => {
      if (event.key === "`") this.#element.hidden = !this.#element.hidden;
    });
  }

  /** The line under the numbers (the graphics setting). */
  setLabel(label: string): void {
    this.#label = label;
  }

  /** Call once per frame with the time now and how long the frame took (ms). */
  frame(
    now: number,
    frameMs: number,
    stats: Readonly<RenderStats>,
    split?: Readonly<{ sim: number; scene: number; draw: number }>,
  ): void {
    if (this.#since < 0) this.#since = now;
    this.#frames++;
    this.#frameTimeTotal += frameMs;
    if (split) {
      this.#split.sim += split.sim;
      this.#split.scene += split.scene;
      this.#split.draw += split.draw;
    }
    if (frameMs > this.#worstFrame) this.#worstFrame = frameMs;

    const elapsed = now - this.#since;
    if (elapsed < REFRESH_MS) return;

    const fps = (this.#frames * 1000) / elapsed;
    const average = this.#frameTimeTotal / this.#frames;
    const memory = (performance as Performance & { memory?: ChromeMemory }).memory;
    this.#text.data =
      `${fps.toFixed(0)} fps · ${average.toFixed(1)} ms (worst ${this.#worstFrame.toFixed(1)})\n` +
      `JS: sim ${(this.#split.sim / this.#frames).toFixed(1)} · scene ${(this.#split.scene / this.#frames).toFixed(1)} · draw ${(this.#split.draw / this.#frames).toFixed(1)} ms\n` +
      `${stats.calls} draw calls · ${stats.triangles.toLocaleString("en")} triangles\n` +
      (memory ? `${(memory.usedJSHeapSize / 1048576).toFixed(0)} MB heap · ` : "") +
      this.#label +
      (stats.resolution < 1 ? ` · ${Math.round(stats.resolution * 100)}% res` : "");

    this.#since = now;
    this.#frames = 0;
    this.#frameTimeTotal = 0;
    this.#worstFrame = 0;
    this.#split.sim = this.#split.scene = this.#split.draw = 0;
  }
}

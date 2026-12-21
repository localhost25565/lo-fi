/** What camera gestures drive. */
export type CameraControl = {
  /** Fractions of the screen height dragged. */
  orbit(dx: number, dy: number): void;
  /** Above 1 zooms out, below 1 zooms in. */
  zoom(factor: number): void;
};

/**
 * What a selected tool does with the pointer (Feed: tap to drop food; Clean:
 * drag to scrub). Coordinates are CSS pixels in the element.
 */
export type PointerTool = {
  tap(x: number, y: number): void;
  /** Return true to take over a one-finger drag that starts here, instead of turning the camera. */
  dragStart(x: number, y: number): boolean;
  drag(x: number, y: number): void;
  dragEnd(): void;
};

type PointerPoint = { x: number; y: number };

/** Pixels a pointer may move and still count as a tap. */
const TAP_SLOP = 8;
/** Longest press that still counts as a tap, in milliseconds. */
const TAP_TIME = 500;

/**
 * Touch-first camera gestures: one finger (or the mouse) drags to turn, two
 * fingers pinch to zoom, and the mouse wheel or trackpad zooms too. With a tool
 * selected, a tap goes to the tool, and the tool may take over one-finger drags.
 */
export class CameraGestures {
  #element: HTMLElement;
  #control: CameraControl;
  #pointers = new Map<number, PointerPoint>();
  #pinchDistance = 0;
  #abort = new AbortController();
  #mode: "none" | "pending" | "orbit" | "tool" = "none";
  #start = { x: 0, y: 0, time: 0 };
  /** The selected tool, or null for none. */
  tool: PointerTool | null = null;

  constructor(element: HTMLElement, control: CameraControl) {
    this.#element = element;
    this.#control = control;
    const options = { signal: this.#abort.signal };
    element.addEventListener("pointerdown", (event) => this.#down(event), options);
    element.addEventListener("pointermove", (event) => this.#move(event), options);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      element.addEventListener(type, (event) => this.#up(event), options);
    }
    element.addEventListener("wheel", (event) => this.#wheel(event), {
      signal: this.#abort.signal,
      passive: false,
    });
  }

  dispose(): void {
    this.#abort.abort();
    this.#pointers.clear();
  }

  #down(event: PointerEvent): void {
    this.#element.setPointerCapture(event.pointerId);
    this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.#pointers.size === 1) {
      this.#mode = "pending";
      this.#start = { ...this.#local(event), time: event.timeStamp };
    }
    if (this.#pointers.size === 2) {
      if (this.#mode === "tool") this.tool?.dragEnd();
      this.#mode = "orbit";
      this.#pinchDistance = this.#currentPinchDistance();
    }
  }

  #local(event: PointerEvent): { x: number; y: number } {
    const rect = this.#element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  #move(event: PointerEvent): void {
    const point = this.#pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    point.x = event.clientX;
    point.y = event.clientY;

    if (this.#pointers.size === 1) {
      if (this.#mode === "pending") {
        const here = this.#local(event);
        if (Math.hypot(here.x - this.#start.x, here.y - this.#start.y) < TAP_SLOP) return;
        this.#mode = this.tool?.dragStart(this.#start.x, this.#start.y) ? "tool" : "orbit";
      }
      if (this.#mode === "tool") {
        const here = this.#local(event);
        this.tool?.drag(here.x, here.y);
        return;
      }
      const height = this.#element.clientHeight || 1;
      this.#control.orbit(dx / height, dy / height);
    } else if (this.#pointers.size === 2) {
      const distance = this.#currentPinchDistance();
      if (this.#pinchDistance > 0 && distance > 0) {
        this.#control.zoom(this.#pinchDistance / distance);
      }
      this.#pinchDistance = distance;
    }
  }

  #up(event: PointerEvent): void {
    if (!this.#pointers.has(event.pointerId)) return;
    if (this.#pointers.size === 1) {
      if (
        this.#mode === "pending" &&
        event.type === "pointerup" &&
        event.timeStamp - this.#start.time < TAP_TIME
      ) {
        this.tool?.tap(this.#start.x, this.#start.y);
      } else if (this.#mode === "tool") {
        this.tool?.dragEnd();
      }
      this.#mode = "none";
    }
    this.#pointers.delete(event.pointerId);
    this.#pinchDistance = this.#pointers.size === 2 ? this.#currentPinchDistance() : 0;
  }

  #wheel(event: WheelEvent): void {
    event.preventDefault();
    // Pixel deltas from trackpads, line deltas from some mice.
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    this.#control.zoom(Math.exp(delta * 0.0015));
  }

  #currentPinchDistance(): number {
    let first: PointerPoint | undefined;
    for (const point of this.#pointers.values()) {
      if (!first) {
        first = point;
      } else {
        return Math.hypot(point.x - first.x, point.y - first.y);
      }
    }
    return 0;
  }
}

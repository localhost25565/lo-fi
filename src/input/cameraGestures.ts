/** What camera gestures drive. */
export type CameraControl = {
  /** Fractions of the screen height dragged. */
  orbit(dx: number, dy: number): void;
  /** Above 1 zooms out, below 1 zooms in. */
  zoom(factor: number): void;
};

type PointerPoint = { x: number; y: number };

/**
 * Touch-first camera gestures: one finger (or the mouse) drags to turn, two
 * fingers pinch to zoom, and the mouse wheel or trackpad zooms too.
 */
export class CameraGestures {
  #element: HTMLElement;
  #control: CameraControl;
  #pointers = new Map<number, PointerPoint>();
  #pinchDistance = 0;
  #abort = new AbortController();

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
    if (this.#pointers.size === 2) this.#pinchDistance = this.#currentPinchDistance();
  }

  #move(event: PointerEvent): void {
    const point = this.#pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    point.x = event.clientX;
    point.y = event.clientY;

    if (this.#pointers.size === 1) {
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

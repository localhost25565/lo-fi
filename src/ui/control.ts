import { SPECIAL_MOVES } from "../content/animals/moves.ts";
import type { Animal } from "../sim/entities/animal.ts";
import { icon } from "./icons.ts";
import { escape } from "./panel.ts";
import { isTouch } from "./touch.ts";
import { TEXT } from "../text/ui.ts";

export type ControlHost = {
  /** The player wants to stop playing as the pet. */
  leave(): void;
  /** The player asked for the special move. */
  special(): void;
};

/** How far (in pixels) the stick's knob can move from its center. */
const REACH = 44;

/**
 * Playing as a pet: a joystick on touch screens, WASD and the arrow keys on a
 * keyboard, and a button for the pet's special move (Space). Tapping the pet
 * again (or Esc) stops; screen readers also get a Leave button. Gives the steering as a stick position, x to the right and y
 * forward, each from -1 to 1; the game turns that into the habitat's frame
 * from where the camera looks.
 */
export class ControlOverlay {
  #host: ControlHost;
  #root: HTMLElement;
  #stick: HTMLElement;
  #knob: HTMLElement;
  #title: HTMLElement;
  #specialButton: HTMLButtonElement;
  #status: HTMLElement;
  #pointer: number | null = null;
  #center = { x: 0, y: 0 };
  #touch = { x: 0, y: 0 };
  #keys = new Set<string>();
  #animal: Animal | null = null;
  #statusText = "";
  /** The stick's position, from the joystick and the keys together. */
  readonly input = { x: 0, y: 0 };

  constructor(parent: HTMLElement, host: ControlHost) {
    this.#host = host;
    const root = document.createElement("div");
    root.className = "control";
    root.hidden = true;
    root.innerHTML = `
      <div class="visually-hidden">
        <div class="control-title" role="status"></div>
        <button type="button" data-control="leave" tabindex="-1" aria-keyshortcuts="Escape">${TEXT.leave}</button>
      </div>
      <div class="control-stick" role="application" aria-label="${TEXT.joystick}"><span class="control-knob"></span></div>
      <div class="control-actions">
        <p class="control-status" aria-live="polite"></p>
        <button type="button" class="control-special" data-control="special" aria-keyshortcuts="Space"></button>
      </div>`;
    parent.append(root);
    this.#root = root;
    this.#stick = root.querySelector(".control-stick") as HTMLElement;
    this.#knob = root.querySelector(".control-knob") as HTMLElement;
    this.#title = root.querySelector(".control-title") as HTMLElement;
    this.#specialButton = root.querySelector(".control-special") as HTMLButtonElement;
    this.#status = root.querySelector(".control-status") as HTMLElement;
    root.addEventListener("click", (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>("[data-control]")?.dataset
        .control;
      if (action === "leave") this.#host.leave();
      // Presses already did it (below); this is the keyboard and screen readers.
      else if (action === "special" && event.detail === 0) this.#host.special();
    });
    // On press, not on click: browsers send no click for a second finger, and
    // the first one is on the stick.
    this.#specialButton.addEventListener("pointerdown", (event) => {
      if (event.button === 0) this.#host.special();
    });
    this.#stick.addEventListener("pointerdown", this.#down);
    this.#stick.addEventListener("pointermove", this.#move);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      this.#stick.addEventListener(type, this.#up);
    }
    window.addEventListener("keydown", this.#keyDown);
    window.addEventListener("keyup", this.#keyUp);
    window.addEventListener("blur", this.#blur);
  }

  get active(): boolean {
    return this.#animal !== null;
  }

  /** How to move and how to stop, for this device. */
  get hint(): string {
    const name = this.#animal?.name ?? "";
    return isTouch() ? TEXT.controlHintTouch(name) : TEXT.controlHint;
  }

  /** Shows the controls for a pet; `side` is where the stick goes. */
  show(animal: Animal, side: "left" | "right"): void {
    this.#animal = animal;
    this.#root.hidden = false;
    this.#root.dataset.side = side;
    this.#title.textContent = TEXT.playing(animal.name);
    const move = SPECIAL_MOVES[animal.breed.kind];
    this.#specialButton.innerHTML = `${icon("zap")}<span>${escape(move.name)}</span>`;
    this.#statusText = "";
    this.#status.textContent = this.hint;
    this.#reset();
  }

  hide(): void {
    this.#animal = null;
    this.#root.hidden = true;
    this.#reset();
  }

  /** Reads the keys and the stick into `input`, and shows why tricks can't happen now. */
  update(): void {
    const animal = this.#animal;
    if (!animal) return;
    const keys = this.#keys;
    let x = this.#touch.x;
    let y = this.#touch.y;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
    if (keys.has("KeyW") || keys.has("ArrowUp")) y += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) y -= 1;
    const length = Math.hypot(x, y);
    this.input.x = length > 1 ? x / length : x;
    this.input.y = length > 1 ? y / length : y;
    const limit = animal.controlLimit;
    const text = limit ? TEXT.slow[limit] : "";
    if (text !== this.#statusText) {
      this.#statusText = text;
      this.#status.textContent = text || this.hint;
    }
    this.#specialButton.disabled = limit !== null || animal.specialLeft > 0;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.#keyDown);
    window.removeEventListener("keyup", this.#keyUp);
    window.removeEventListener("blur", this.#blur);
    this.#root.remove();
  }

  #reset(): void {
    this.#keys.clear();
    this.#touch.x = this.#touch.y = 0;
    this.input.x = this.input.y = 0;
    this.#pointer = null;
    this.#knob.style.transform = "";
  }

  #down = (event: PointerEvent): void => {
    if (this.#pointer !== null) return;
    this.#pointer = event.pointerId;
    this.#stick.setPointerCapture(event.pointerId);
    const box = this.#stick.getBoundingClientRect();
    this.#center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    this.#move(event);
    event.preventDefault();
  };

  #move = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointer) return;
    let dx = event.clientX - this.#center.x;
    let dy = event.clientY - this.#center.y;
    const length = Math.hypot(dx, dy);
    if (length > REACH) {
      dx *= REACH / length;
      dy *= REACH / length;
    }
    this.#knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.#touch.x = dx / REACH;
    this.#touch.y = -dy / REACH;
  };

  #up = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pointer) return;
    this.#pointer = null;
    this.#touch.x = this.#touch.y = 0;
    this.#knob.style.transform = "";
  };

  #keyDown = (event: KeyboardEvent): void => {
    if (!this.#animal || event.target instanceof HTMLInputElement) return;
    if (event.code === "Escape") {
      event.preventDefault();
      this.#host.leave();
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) this.#host.special();
      return;
    }
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(event.code)) {
      event.preventDefault();
      this.#keys.add(event.code);
    }
  };

  #keyUp = (event: KeyboardEvent): void => {
    this.#keys.delete(event.code);
  };

  #blur = (): void => {
    this.#keys.clear();
  };
}

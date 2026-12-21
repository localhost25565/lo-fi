import { icon } from "./icons.ts";
import { TEXT } from "./text.ts";

/** Game speeds the dev control cycles through, to check slow things (sickness, death) quickly. */
const SPEEDS = [1, 10, 60] as const;

/**
 * Dev builds only: a game-speed control (1×, 10×, 60×), for testing warning
 * signs, sickness and death without waiting. Never in production builds.
 */
export class DevTools {
  #button: HTMLButtonElement;
  #index = 0;

  constructor(parent: HTMLElement, start: number, onSpeed: (speed: number) => void) {
    this.#button = document.createElement("button");
    this.#button.type = "button";
    this.#button.className = "dev-speed";
    this.#button.setAttribute("aria-label", TEXT.speed);
    this.#index = Math.max(0, SPEEDS.indexOf(start as (typeof SPEEDS)[number]));
    const show = () => {
      this.#button.innerHTML = `${icon("fastForward")}<span>${SPEEDS[this.#index]}×</span>`;
    };
    this.#button.addEventListener("click", () => {
      this.#index = (this.#index + 1) % SPEEDS.length;
      show();
      onSpeed(SPEEDS[this.#index] ?? 1);
    });
    show();
    parent.append(this.#button);
  }
}

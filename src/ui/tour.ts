import { isCompact, isTouch } from "./touch.ts";
import { TOUR_STEPS, type TourStep } from "../sim/onboarding.ts";
import type { Player } from "../sim/player.ts";
import { escape } from "./panel.ts";
import { LAUNCH_TEXT, TOUR_TEXT } from "../text/ui.ts";

/** What the player just did, as far as the tour cares. */
type TourTool = "feed" | "clean" | "build" | "brush" | "none";

export type TourSignal =
  | "look"
  | "fed"
  | "scrubbed"
  | "home"
  | "controlled"
  | "released"
  | `tool:${TourTool}`
  | `sheet:${"pets" | "pet" | "shop" | "settings" | "friends" | "add" | "none"}`;

export type TourHost = {
  player: Player;
  /** The pet the tour is about: its name and breed. */
  pet(): { name: string; breed: string } | null;
  /** The tour moved on or ended: save. */
  changed(): void;
  done(): void;
};

/** One phase of a step: what to point at, and what it says. */
type Phase = { target: string | null; text: string; next?: boolean };

/** How often the spotlight follows its target (ms). */
const FOLLOW_MS = 200;

/**
 * The product tour: spotlights one part of the real screen at a time with one
 * short sentence, and waits for the player to do it for real (feed, scrub,
 * open the pet's info). Shop and Home are pointed out, not forced. A Skip
 * button on every step; each step done is saved, so a reload carries on and a
 * finished tour never comes back (Settings can replay it). The dimming is
 * visual only: every tap still reaches the game.
 */
export class Tour {
  #host: TourHost;
  #root: HTMLElement;
  #spot: HTMLElement;
  #bubble: HTMLElement;
  #step: TourStep | null;
  #tool: TourTool = "none";
  #sheet = "none";
  #controlling = false;
  #target: string | null = null;
  #lastFollow = -Infinity;
  #key = "";

  constructor(host: TourHost, parent: HTMLElement = document.body) {
    this.#host = host;
    this.#root = document.createElement("div");
    this.#root.className = "tour";
    this.#root.innerHTML = `<div class="tour-spot" hidden></div>
      <div class="tour-bubble" role="dialog" aria-live="polite" aria-label="${TOUR_TEXT.label}"></div>`;
    this.#spot = this.#root.querySelector(".tour-spot") as HTMLElement;
    this.#bubble = this.#root.querySelector(".tour-bubble") as HTMLElement;
    this.#bubble.addEventListener("click", (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>("[data-tour]")?.dataset
        .tour;
      if (action === "skip") this.#skip();
      else if (action === "next") this.#finishStep();
    });
    parent.append(this.#root);
    this.#step = host.player.tourStep;
    window.addEventListener("resize", this.#onResize);
    this.#show();
  }

  get active(): boolean {
    return this.#step !== null;
  }

  /** Something happened in the game; moves the tour on when it's what the step waits for. */
  signal(signal: TourSignal): void {
    if (signal.startsWith("tool:")) this.#tool = signal.slice(5) as TourTool;
    if (signal.startsWith("sheet:")) this.#sheet = signal.slice(6);
    if (signal === "controlled") this.#controlling = true;
    const step = this.#step;
    const done =
      (step === "look" && signal === "look") ||
      (step === "feed" && signal === "fed") ||
      (step === "clean" && signal === "scrubbed") ||
      (step === "pets" && signal === "sheet:pet") ||
      (step === "shop" && signal === "sheet:shop") ||
      (step === "play" && signal === "released" && this.#controlling) ||
      (step === "home" && signal === "home");
    if (signal === "released") this.#controlling = false;
    if (done) this.#finishStep();
    else this.#show();
  }

  /** Keeps the spotlight on its target (call every frame; it checks a few times a second). */
  update(now: number): void {
    if (!this.#step || now - this.#lastFollow < FOLLOW_MS) return;
    this.#lastFollow = now;
    this.#follow();
  }

  dispose(): void {
    window.removeEventListener("resize", this.#onResize);
    this.#root.remove();
  }

  #onResize = (): void => this.#follow();

  #finishStep(): void {
    if (!this.#step) return;
    this.#host.player.finishTourStep(this.#step);
    this.#step = this.#host.player.tourStep;
    this.#host.changed();
    if (this.#step) this.#show();
    else this.#end();
  }

  #skip(): void {
    this.#host.player.skipTour();
    this.#step = null;
    this.#host.changed();
    this.#end();
  }

  #end(): void {
    this.dispose();
    this.#host.done();
  }

  #phase(step: TourStep): Phase {
    const pet = this.#host.pet();
    const name = pet?.name ?? "your pet";
    switch (step) {
      case "look":
        return { target: null, text: TOUR_TEXT.look(name, pet?.breed ?? "pet") };
      case "feed":
        return this.#tool === "feed"
          ? { target: null, text: TOUR_TEXT.feedDrop }
          : { target: '[data-tool="feed"]', text: TOUR_TEXT.feedPick };
      case "clean":
        return this.#tool === "clean"
          ? { target: null, text: TOUR_TEXT.cleanScrub }
          : { target: '[data-tool="clean"]', text: TOUR_TEXT.cleanPick };
      case "pets":
        return this.#sheet === "pets"
          ? { target: '.sheet [data-action="pet"]', text: TOUR_TEXT.petsPick(name) }
          : { target: '.bottom-bar [data-action="pets"]', text: TOUR_TEXT.petsOpen(name) };
      case "shop":
        return { target: '.bottom-bar [data-action="shop"]', text: TOUR_TEXT.shop, next: true };
      case "play":
        return this.#controlling
          ? { target: null, text: isTouch() ? TOUR_TEXT.playMoveTouch(name) : TOUR_TEXT.playMove }
          : { target: null, text: TOUR_TEXT.playTap(name) };
      case "home":
        return { target: ".bottom-bar .home-button", text: TOUR_TEXT.home, next: true };
    }
  }

  #show(): void {
    const step = this.#step;
    if (!step) return;
    const phase = this.#phase(step);
    const number = TOUR_STEPS.indexOf(step) + 1;
    const last = number === TOUR_STEPS.length;
    const key = `${step}:${phase.text}`;
    this.#target = phase.target;
    if (key !== this.#key) {
      this.#key = key;
      const next = phase.next
        ? `<button type="button" class="primary small" data-tour="next">${last ? LAUNCH_TEXT.tourDone : LAUNCH_TEXT.tourNext}</button>`
        : "";
      this.#bubble.innerHTML = `<p>${escape(phase.text)}</p>
        <div class="tour-row"><span class="tour-count">${LAUNCH_TEXT.tourStep(number, TOUR_STEPS.length)}</span>
        <button type="button" class="tour-skip" data-tour="skip">${LAUNCH_TEXT.tourSkip}</button>${next}</div>`;
    }
    this.#follow();
  }

  /** Puts the spotlight on the target and the bubble next to it. */
  #follow(): void {
    const target = this.#target ? document.querySelector<HTMLElement>(this.#target) : null;
    const rect = target && target.offsetParent !== null ? target.getBoundingClientRect() : null;
    const bubble = this.#bubble.style;
    // On phones a sheet or page covers the game: the tour waits, unless it points inside it.
    const sheet = document.querySelector(".sheet:not([hidden])");
    this.#root.hidden = isCompact() && sheet !== null && !sheet.contains(target);
    if (!rect) {
      // Nothing to point at (a step on the 3D view): the bubble waits at the top, no dimming.
      this.#spot.hidden = true;
      bubble.top = "calc(var(--safe-top) + 66px)";
      bubble.bottom = "auto";
      bubble.left = "50%";
      return;
    }
    const pad = 6;
    this.#spot.hidden = false;
    this.#spot.style.transform = `translate(${rect.left - pad}px, ${rect.top - pad}px)`;
    this.#spot.style.width = `${rect.width + pad * 2}px`;
    this.#spot.style.height = `${rect.height + pad * 2}px`;
    // Next to the target, unless it sits inside an open sheet (then at the top, clear of it).
    const inSheet = target?.closest(".sheet") !== null;
    if (inSheet) {
      bubble.top = "calc(var(--safe-top) + 66px)";
      bubble.bottom = "auto";
      bubble.left = "50%";
    } else {
      // Above the target; below it when the target is near the top.
      const nearTop = rect.top + rect.height / 2 < innerHeight / 2;
      bubble.top = nearTop ? `${rect.bottom + 14}px` : "auto";
      bubble.bottom = nearTop ? "auto" : `${innerHeight - rect.top + 14}px`;
      const half = Math.min(innerWidth - 24, 400) / 2;
      const center = Math.min(
        innerWidth - half - 12,
        Math.max(half + 12, rect.left + rect.width / 2),
      );
      bubble.left = `${center}px`;
    }
  }
}

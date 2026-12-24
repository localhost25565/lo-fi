import type { Animal } from "../sim/entities/animal.ts";
import type { Habitat } from "../sim/habitats/habitat.ts";
import { xpForLevel } from "../sim/progress/progress.ts";
import type { World } from "../sim/world.ts";
import { type Question, ask } from "./ask.ts";
import bug from "./icons/bug.svg" with { type: "text" };
import { escape } from "./panel.ts";

/** What the panel needs from the game around it. */
export type DebugHost = {
  world: World;
  /** The habitat on screen, or null on the home map. */
  habitat(): Habitat | null;
  open(habitatId: string): void;
  home(): void;
  speed(): number;
  setSpeed(speed: number): void;
  showStats(show: boolean): void;
  /** Erases the save and starts at first launch. */
  newGame(): void;
  /** Replaces the save with the test world (all eight animals). */
  testWorld(): void;
  server(): string;
  setServer(url: string): void;
};

/** Game speeds, to check slow things (sickness, death) quickly. */
const SPEEDS = [1, 10, 60] as const;
/** How often the numbers follow the game while the panel is open (ms). */
const REFRESH_MS = 500;
const STATS_KEY = "lo-fi:debug-stats";

/** Styled here, not in the stylesheet, so production CSS carries none of it. */
const STYLE = `
.debug-toggle, .debug { position: fixed; left: calc(env(safe-area-inset-left, 0px) + 12px);
  background: var(--material-strong); -webkit-backdrop-filter: blur(20px) saturate(1.6);
  backdrop-filter: blur(20px) saturate(1.6); box-shadow: 0 4px 24px rgb(0 0 0 / 0.16); }
.debug-toggle { top: calc(var(--safe-top) + 62px); display: grid; place-items: center;
  width: 44px; height: 44px; border-radius: 50%; }
.debug-toggle[aria-expanded="true"] { background: var(--accent); color: #fff; }
body.launching .debug-toggle, body.launching .debug { display: none; }
.debug-toggle { z-index: 1; }
.debug { inset: 0 auto 0 0; box-sizing: border-box; width: min(340px, 100vw); background: var(--sheet);
  -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: 1px 0 0 rgb(0 0 0 / 0.1);
  overflow-y: auto; overscroll-behavior: contain;
  padding: calc(var(--safe-top) + 114px) 14px calc(var(--safe-bottom) + 14px);
  color: var(--label); font-size: 0.875rem; }
.debug[hidden] { display: none; }
body.page-open .debug-toggle, body.page-open .debug { display: none; }
@media (max-width: 959px), (max-height: 520px) {
  body.sheet-open .debug-toggle, body.sheet-open .debug { display: none; } }
.debug h3 { margin: 12px 0 6px; font-size: 0.75rem; text-transform: uppercase;
  letter-spacing: 0.04em; color: var(--label-2); }
.debug .row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.debug .row button { min-height: 40px; padding: 0 12px; border-radius: 12px;
  background: rgb(0 0 0 / 0.06); font-weight: 600; }
.debug .row [aria-pressed="true"] { background: var(--accent); color: #fff; }
.debug .row .risky { background: rgb(179 38 60 / 0.1); color: var(--urgent); }
.debug .note { margin: 0 0 6px; color: var(--label-2); }
.debug .slider, .debug .slider input { min-height: 34px; height: 34px; }
.debug .slider output { width: 2.4em; text-align: right; font-variant-numeric: tabular-nums; }
.debug .row input { flex: 1; min-width: 0; box-sizing: border-box; min-height: 40px; padding: 0 12px;
  border: 0; border-radius: 12px; background: rgb(0 0 0 / 0.06); font: inherit; color: inherit;
  -webkit-user-select: text; user-select: text; }
`;

const NEW_GAME: Question = {
  title: "Start a new game?",
  text: "The game on this device is erased and first launch opens.",
  confirm: "New game",
  danger: true,
};
const TEST_WORLD: Question = {
  title: "Open the test world?",
  text: "All eight animals, grown up. It replaces the game on this device.",
  confirm: "Replace",
  danger: true,
};

function button(action: string, label: string, pressed?: boolean, id = ""): string {
  const state = pressed === undefined ? "" : ` aria-pressed="${pressed}"`;
  return `<button type="button" data-debug="${action}" data-id="${escape(id)}"${state}>${escape(label)}</button>`;
}

/**
 * Dev builds only: one panel to control the game while checking it by hand:
 * time, places, coins and levels, pets' needs and health, the stats overlay
 * and which game is loaded. The bug button or the backquote key (`) opens it.
 */
export class DebugPanel {
  #host: DebugHost;
  #toggle: HTMLButtonElement;
  #panel: HTMLElement;
  #petId = "";
  #stats = localStorage.getItem(STATS_KEY) === "1";
  #drawn = "";

  constructor(parent: HTMLElement, host: DebugHost) {
    this.#host = host;
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);

    this.#toggle = document.createElement("button");
    this.#toggle.type = "button";
    this.#toggle.className = "debug-toggle";
    this.#toggle.setAttribute("aria-label", "Debug panel");
    this.#toggle.setAttribute("aria-expanded", "false");
    this.#toggle.innerHTML = bug.trim().replace("<svg", '<svg class="icon" aria-hidden="true"');
    this.#toggle.addEventListener("click", () => this.#open(this.#panel.hidden !== false));

    this.#panel = document.createElement("section");
    this.#panel.className = "debug";
    this.#panel.hidden = true;
    this.#panel.setAttribute("aria-label", "Debug panel");
    this.#panel.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-debug]");
      if (target) this.#click(target.dataset.debug ?? "", target.dataset.id ?? "");
    });
    this.#panel.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      if (!input.dataset.need) return;
      this.#pet()
        ?.needs.find((need) => need.id === input.dataset.need)
        ?.set(Number(input.value));
      this.#sync();
    });
    // Typing and sliding here never reaches the game's own keys (except the panel's).
    this.#panel.addEventListener("keydown", (event) => {
      if (event.key !== "`") event.stopPropagation();
    });
    window.addEventListener("keydown", (event) => {
      if (event.key !== "`" || event.repeat) return;
      event.preventDefault();
      this.#open(this.#panel.hidden !== false);
    });
    parent.append(this.#toggle, this.#panel);
    setInterval(() => this.#refresh(), REFRESH_MS);
    host.showStats(this.#stats);
  }

  #open(open: boolean): void {
    this.#panel.hidden = !open;
    this.#toggle.setAttribute("aria-expanded", String(open));
    this.#refresh();
  }

  #pets(): Animal[] {
    return this.#host.world.habitats.flatMap((habitat) => habitat.animals);
  }

  /** The picked pet; until one is picked, the first where the player is. */
  #pet(): Animal | undefined {
    const pets = this.#pets();
    return (
      pets.find((pet) => pet.id === this.#petId) ?? this.#host.habitat()?.animals[0] ?? pets[0]
    );
  }

  /** Redraws when what's listed changed; otherwise only moves the numbers. */
  #refresh(): void {
    if (this.#panel.hidden) return;
    const html = this.#render();
    if (html !== this.#drawn) {
      this.#drawn = html;
      const typed = this.#panel.querySelector<HTMLInputElement>("[name=server]");
      const focused = document.activeElement as HTMLElement | null;
      const again =
        focused && this.#panel.contains(focused) && focused.dataset.debug
          ? `[data-debug="${focused.dataset.debug}"][data-id="${focused.dataset.id ?? ""}"]`
          : "";
      this.#panel.innerHTML = html;
      const server = this.#panel.querySelector<HTMLInputElement>("[name=server]");
      if (server) server.value = typed?.value ?? this.#host.server();
      if (again) this.#panel.querySelector<HTMLElement>(again)?.focus({ preventScroll: true });
    }
    this.#sync();
  }

  /** The numbers that move by themselves. */
  #sync(): void {
    const { world } = this.#host;
    const pet = this.#pet();
    const set = (name: string, text: string) => {
      const element = this.#panel.querySelector(`[data-show="${name}"]`);
      if (element) element.textContent = text;
    };
    set(
      "player",
      `Level ${world.progress.level} · ${Math.floor(world.progress.xp)} XP · ${world.wallet.coins} coins`,
    );
    if (!pet) return;
    set(
      "pet",
      `${pet.breed.name} · ${pet.state} · health ${Math.round(pet.health * 100)}% · ${pet.age.toFixed(1)} days old`,
    );
    for (const need of pet.needs) {
      set(`need-${need.id}`, need.value.toFixed(2));
      const slider = this.#panel.querySelector<HTMLInputElement>(`[data-need="${need.id}"]`);
      // Never pull a slider out from under the finger.
      if (slider && !slider.matches(":active")) slider.value = String(need.value);
    }
  }

  #render(): string {
    const { world } = this.#host;
    const here = this.#host.habitat();
    const pet = this.#pet();
    const speed = this.#host.speed();
    const needs = (pet?.needs ?? [])
      .map(
        (need) =>
          `<label class="slider"><span>${need.id}</span><input type="range" min="0" max="${need.max}" step="0.01" data-need="${need.id}" /><output data-show="need-${need.id}"></output></label>`,
      )
      .join("");
    return `<h3>Time</h3>
      <div class="row">${SPEEDS.map((s) => button("speed", `${s}×`, s === speed, String(s))).join("")}
        ${button("noon", "Next noon")}${button("midnight", "Next midnight")}</div>
      <h3>Go to</h3>
      <div class="row">${button("home", "Home map", here === null)}${world.habitats
        .map((h) => button("open", h.name, h === here, h.id))
        .join("")}</div>
      <h3>Player</h3>
      <p class="note" data-show="player"></p>
      <div class="row">${button("coins", "+100 coins")}${button("level", "+1 level", undefined, "1")}${button("level", "+10 levels", undefined, "10")}</div>
      <h3>Pet</h3>
      <div class="row">${this.#pets()
        .map((p) => button("pet", p.name, p === pet, p.id))
        .join("")}</div>
      ${
        pet
          ? `<p class="note" data-show="pet"></p>${needs}
      <div class="row">${button("fill", "Fill needs")}${button("heal", "Heal")}${button("sick", "Make sick")}${button("dying", "Near death")}${button("baby", "Make baby")}${button("adult", "Grow up")}</div>`
          : ""
      }
      ${here ? `<h3>${escape(here.name)}</h3><div class="row">${button("dirty", "Make dirty")}${button("clean", "Clean up")}</div>` : ""}
      <h3>Display</h3>
      <div class="row">${button("stats", "Stats on screen", this.#stats)}</div>
      <h3>Game</h3>
      <div class="row"><button type="button" class="risky" data-debug="new" data-id="">New game</button>
        <button type="button" class="risky" data-debug="test" data-id="">Test world</button></div>
      <h3>Server</h3>
      <div class="row"><input name="server" aria-label="Server address" autocomplete="off" spellcheck="false" />${button("server", "Use")}</div>`;
  }

  /** Harms a pet the way the game does (it starves), until its health is below `health`. */
  #harm(pet: Animal, health: number): void {
    pet.need("food")?.set(0);
    for (let i = 0; i < 1000 && pet.health > health; i++) pet.updateHealth(5);
  }

  /** Every need met, and not past the point where it's too much. */
  #fill(pet: Animal): void {
    for (const need of pet.needs) need.set(Math.min(1, need.noticeAbove));
  }

  /** Moves the time on to the next time the in-game clock shows `hour`. */
  #skipTo(hour: number): void {
    const { world } = this.#host;
    let day = world.dayNight.day(world.time);
    while (world.dayNight.timeAt(day, hour) <= world.time + 1) day++;
    world.time = world.dayNight.timeAt(day, hour);
  }

  #click(action: string, id: string): void {
    const host = this.#host;
    const { world } = host;
    const pet = this.#pet();
    const here = host.habitat();
    if (action === "speed") host.setSpeed(Number(id));
    else if (action === "noon") this.#skipTo(12);
    else if (action === "midnight") this.#skipTo(0);
    else if (action === "home") host.home();
    else if (action === "open") host.open(id);
    else if (action === "coins") world.wallet.earn(100);
    else if (action === "level") {
      const { progress } = world;
      const unlocked = progress.habitatsUnlocked;
      progress.earn(xpForLevel(progress.level + Number(id)) - progress.xp);
      world.events.push({
        type: "level",
        level: progress.level,
        newHabitat: progress.habitatsUnlocked > unlocked,
      });
    } else if (action === "pet") this.#petId = id;
    else if (action === "stats") {
      this.#stats = !this.#stats;
      localStorage.setItem(STATS_KEY, this.#stats ? "1" : "0");
      host.showStats(this.#stats);
    } else if (action === "dirty" && here) here.dirt = 1;
    else if (action === "clean" && here) here.dirt = 0;
    else if (action === "server") {
      const input = this.#panel.querySelector<HTMLInputElement>("[name=server]");
      host.setServer(input?.value.trim() ?? "");
    } else if (action === "new") {
      void ask(NEW_GAME).then((yes) => yes && host.newGame());
    } else if (action === "test") {
      void ask(TEST_WORLD).then((yes) => yes && host.testWorld());
    } else if (pet) {
      if (action === "fill") this.#fill(pet);
      else if (action === "heal" && pet.alive) {
        this.#fill(pet);
        for (let i = 0; i < 1000 && pet.health < 1; i++) pet.updateHealth(5);
      } else if (action === "sick") this.#harm(pet, 0.5);
      else if (action === "dying") this.#harm(pet, 0.2);
      else if (action === "baby") pet.age = 0;
      else if (action === "adult") pet.age = Math.max(pet.age, pet.breed.growth.adultAge);
    }
    this.#refresh();
  }
}

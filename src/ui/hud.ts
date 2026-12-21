import type { Animal } from "../sim/entities/animal.ts";
import type { Habitat } from "../sim/habitats/habitat.ts";
import type { WorldEvent } from "../sim/step.ts";
import type { World } from "../sim/world.ts";
import { type IconName, icon } from "./icons.ts";
import {
  HABITAT_ICON,
  KIND_ICON,
  NEED_ICON,
  NEED_NAME,
  STATE_NAME,
  TEXT,
  ageText,
  causeText,
  clockText,
  habitatSize,
  needStatus,
  signMessage,
  signWord,
  stateMessage,
} from "./text.ts";

export type Tool = "feed" | "clean";

export type HudActions = {
  selectTool(tool: Tool | null): void;
  openHabitat(id: string): void;
};

type Sheet = { kind: "pets" } | { kind: "pet"; id: string } | { kind: "home" };

/** How often open sheets and the clock refresh, in milliseconds. */
const REFRESH_MS = 250;
/** How long a message stays, in milliseconds. */
const TOAST_MS = 5000;

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A status chip: an icon and a word, so it never relies on color alone. */
function chip(level: number, iconName: IconName, word: string): string {
  return `<span class="chip level-${level}">${icon(iconName)}<span>${escape(word)}</span></span>`;
}

function stateIcon(animal: Animal): IconName {
  if (animal.state === "dead") return "heart";
  if (animal.state === "sick" || animal.state === "dying") return "heartPulse";
  if (animal.signNeed && animal.signLevel > 0) return NEED_ICON[animal.signNeed];
  return "heart";
}

/**
 * The screen around the 3D view, mobile first: a top bar (where you are, the
 * time), the bottom bar (Feed and Clean tools, Pets, Home), sheets for the pet
 * list, a pet's info and the home's habitats, and calm messages. Only reads the
 * world; every change goes through `actions`.
 */
export class Hud {
  #world: World;
  #actions: HudActions;
  #habitat: Habitat;
  #tool: Tool | null = null;
  #sheet: Sheet | null = null;
  #sheetKey = "";
  #lastRefresh = -Infinity;
  #wasSick = new Set<string>();
  #el: {
    place: HTMLElement;
    clock: HTMLElement;
    bar: HTMLElement;
    home: HTMLElement;
    sheet: HTMLElement;
    sheetBody: HTMLElement;
    toasts: HTMLElement;
    hint: HTMLElement;
  };

  constructor(parent: HTMLElement, world: World, habitat: Habitat, actions: HudActions) {
    this.#world = world;
    this.#habitat = habitat;
    this.#actions = actions;
    const root = document.createElement("div");
    root.className = "hud";
    root.innerHTML = `
      <header class="top-bar">
        <button class="place" type="button" data-action="home"></button>
        <div class="clock" role="timer" aria-live="off"></div>
      </header>
      <div class="hint" hidden></div>
      <section class="sheet" hidden aria-modal="false" role="dialog">
        <div class="sheet-body"></div>
      </section>
      <div class="toasts" role="status" aria-live="polite"></div>
      <nav class="bottom-bar" aria-label="Main controls">
        <button type="button" class="tool" data-action="tool" data-tool="feed" aria-pressed="false" aria-keyshortcuts="1">
          ${icon("utensils")}<span>${TEXT.feed}</span></button>
        <button type="button" class="tool" data-action="tool" data-tool="clean" aria-pressed="false" aria-keyshortcuts="2">
          ${icon("brushCleaning")}<span>${TEXT.clean}</span></button>
        <span class="divider" aria-hidden="true"></span>
        <button type="button" data-action="pets">${icon("pawPrint")}<span>${TEXT.pets}</span></button>
        <button type="button" data-action="home" class="home-button">${icon("house")}<span>${TEXT.home}</span></button>
      </nav>`;
    parent.append(root);
    const find = (selector: string) => {
      const element = root.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`hud: no ${selector}`);
      return element;
    };
    this.#el = {
      place: find(".place"),
      clock: find(".clock"),
      bar: find(".bottom-bar"),
      home: find(".home-button"),
      sheet: find(".sheet"),
      sheetBody: find(".sheet-body"),
      toasts: find(".toasts"),
      hint: find(".hint"),
    };
    root.addEventListener("click", (event) => this.#click(event));
    window.addEventListener("keydown", (event) => this.#key(event));
    this.setHabitat(habitat);
  }

  /** The habitat on screen. */
  setHabitat(habitat: Habitat): void {
    this.#habitat = habitat;
    this.#el.place.innerHTML = `${icon(HABITAT_ICON[habitat.kind])}<span>${escape(habitat.name)}</span>`;
    this.#el.place.setAttribute("aria-label", `${habitat.name}. Open your home`);
    if (this.#sheet?.kind === "pets" || this.#sheet?.kind === "pet") this.#closeSheet();
    this.#refresh(true);
  }

  /** Shows which tool is selected (and a one-line hint for it). */
  setTool(tool: Tool | null): void {
    this.#tool = tool;
    for (const button of this.#el.bar.querySelectorAll<HTMLElement>("[data-tool]")) {
      button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
    }
    this.#el.hint.hidden = tool === null;
    this.#el.hint.textContent =
      tool === "feed" ? TEXT.feedHint : tool === "clean" ? TEXT.cleanHint : "";
  }

  /** A calm message at the top of the screen. */
  toast(message: string, urgent = false): void {
    const item = document.createElement("div");
    item.className = urgent ? "toast urgent" : "toast";
    item.textContent = message;
    this.#el.toasts.append(item);
    while (this.#el.toasts.children.length > 3) this.#el.toasts.firstElementChild?.remove();
    setTimeout(() => {
      item.classList.add("leaving");
      setTimeout(() => item.remove(), 400);
    }, TOAST_MS);
  }

  /**
   * Turns the world's news into messages. Call once a frame; it empties the
   * list. News that happens at the same moment to several pets is grouped
   * ("Earl, Kiwi and Pip are getting hungry.").
   */
  readEvents(events: WorldEvent[]): void {
    const groups = new Map<
      string,
      { names: string[]; make: (names: string[]) => string | null; urgent: boolean }
    >();
    const add = (
      key: string,
      name: string,
      make: (names: string[]) => string | null,
      urgent = false,
    ) => {
      const group = groups.get(key) ?? { names: [], make, urgent };
      group.names.push(name);
      groups.set(key, group);
    };
    for (const event of events) {
      if (event.type === "sign") {
        // "Full" is a first sign, not news; "getting hungry" is.
        if (!event.low && event.level < 2) continue;
        add(`sign:${event.need}:${event.low}`, event.name, (names) =>
          signMessage(names, event.need, event.low),
        );
      } else if (event.type === "state") {
        // Getting better is good news only after being sick.
        const animal = this.#world.animal(event.animalId);
        if (event.state === "healthy" && !this.#wasSick.delete(event.animalId)) continue;
        if (event.state === "sick" || event.state === "dying") this.#wasSick.add(event.animalId);
        const why = animal ? causeText(animal) : "";
        add(
          `state:${event.state}:${why}`,
          event.name,
          (names) => stateMessage(names, event.state, why),
          event.state === "dying" || event.state === "dead",
        );
      } else if (event.type === "habitat" && event.dirty) {
        const tank = this.#world.habitat(event.habitatId)?.kind === "tank";
        this.toast(
          tank
            ? `The ${event.name.toLowerCase()} needs a water change.`
            : `The ${event.name.toLowerCase()} needs cleaning.`,
        );
      }
    }
    for (const group of groups.values()) {
      const message = group.make(group.names);
      if (message) this.toast(message, group.urgent);
    }
    events.length = 0;
  }

  /** Refreshes the clock, the Home button's attention mark and any open sheet. */
  update(now: number): void {
    if (now - this.#lastRefresh < REFRESH_MS) return;
    this.#lastRefresh = now;
    this.#refresh(false);
  }

  #refresh(force: boolean): void {
    const world = this.#world;
    const night = world.isNight;
    this.#el.clock.innerHTML = `${icon(night ? "moon" : "sun")}<span>${clockText(world.dayNight.hour(world.time))}</span>`;
    this.#el.clock.setAttribute(
      "aria-label",
      `${night ? "Night" : "Day"}, ${clockText(world.dayNight.hour(world.time))}`,
    );

    // The Home button shows when another habitat needs attention (an icon and a thicker ring, not only color).
    let elsewhere = 0;
    for (const habitat of world.habitats) {
      if (habitat !== this.#habitat) elsewhere = Math.max(elsewhere, habitat.attention);
    }
    this.#el.home.dataset.attention = String(elsewhere >= 2 ? elsewhere : 0);
    this.#el.place.dataset.attention = String(
      this.#habitat.attention >= 2 ? this.#habitat.attention : 0,
    );

    const sheet = this.#sheet;
    if (!sheet) return;
    const key = this.#sheetSignature(sheet);
    if (force || key !== this.#sheetKey) {
      this.#sheetKey = key;
      this.#el.sheetBody.innerHTML = this.#renderSheet(sheet);
    }
    if (sheet.kind === "pet") this.#updatePetValues(sheet.id);
  }

  #click(event: MouseEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    if (action === "tool") {
      const tool = target.dataset.tool as Tool;
      this.#actions.selectTool(this.#tool === tool ? null : tool);
    } else if (action === "pets") {
      this.#toggleSheet({ kind: "pets" });
    } else if (action === "home") {
      this.#toggleSheet({ kind: "home" });
    } else if (action === "pet" && target.dataset.id) {
      this.#openSheet({ kind: "pet", id: target.dataset.id });
    } else if (action === "habitat" && target.dataset.id) {
      this.#closeSheet();
      this.#actions.openHabitat(target.dataset.id);
    } else if (action === "close") {
      this.#closeSheet();
    } else if (action === "back") {
      this.#openSheet({ kind: "pets" });
    }
  }

  #key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === "1") this.#actions.selectTool(this.#tool === "feed" ? null : "feed");
    else if (event.key === "2") this.#actions.selectTool(this.#tool === "clean" ? null : "clean");
    else if (event.key === "Escape") {
      if (this.#sheet) this.#closeSheet();
      else this.#actions.selectTool(null);
    }
  }

  #toggleSheet(sheet: Sheet): void {
    if (this.#sheet?.kind === sheet.kind) this.#closeSheet();
    else this.#openSheet(sheet);
  }

  #openSheet(sheet: Sheet): void {
    this.#sheet = sheet;
    this.#el.sheet.hidden = false;
    this.#el.sheet.dataset.kind = sheet.kind;
    this.#el.sheet.setAttribute("aria-label", sheet.kind === "home" ? TEXT.habitats : TEXT.pets);
    this.#refresh(true);
    this.#el.sheet.scrollTop = 0;
    this.#el.sheet.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }

  #closeSheet(): void {
    this.#sheet = null;
    this.#sheetKey = "";
    this.#el.sheet.hidden = true;
  }

  /** Changes when a sheet's structure needs redrawing (values update in place). */
  #sheetSignature(sheet: Sheet): string {
    if (sheet.kind === "home") {
      return this.#world.habitats
        .map((h) => `${h.id}:${h.attention}:${h.animals.map((a) => a.state).join()}`)
        .join("|");
    }
    if (sheet.kind === "pets")
      return this.#habitat.animals
        .map((a) => `${a.id}:${a.state}:${a.signNeed}:${a.signLevel}`)
        .join("|");
    const animal = this.#world.animal(sheet.id);
    return `${sheet.id}:${animal?.state}:${animal?.needs.length}`;
  }

  #renderSheet(sheet: Sheet): string {
    const close = `<button type="button" class="icon-button" data-action="close" aria-label="${TEXT.close}">${icon("x")}</button>`;
    if (sheet.kind === "home") {
      const cards = this.#world.habitats
        .map((habitat) => {
          const level = habitat.attention;
          const current = habitat === this.#habitat;
          const pets = habitat.animals.map((a) => escape(a.name)).join(", ");
          const note =
            level >= 3
              ? chip(3, "heartPulse", "A pet is unwell")
              : level >= 2
                ? chip(2, "alert", "Needs care")
                : level === 1
                  ? chip(1, "info", "Check soon")
                  : "";
          return `<li><button type="button" class="card attention-${level}" data-action="habitat" data-id="${habitat.id}" ${current ? 'aria-current="true"' : ""}>
            <span class="card-icon">${icon(HABITAT_ICON[habitat.kind])}</span>
            <span class="card-text"><strong>${escape(habitat.name)}</strong><small>${escape(habitatSize(habitat))}</small><small>${pets}</small></span>
            ${note}</button></li>`;
        })
        .join("");
      return `<div class="sheet-head"><h2>${TEXT.habitats}</h2>${close}</div><ul class="cards">${cards}</ul>`;
    }
    if (sheet.kind === "pets") {
      const rows = this.#habitat.animals
        .map((animal) => {
          const word = animal.state === "dead" ? TEXT.inMemory : signWord(animal);
          return `<li><button type="button" class="card attention-${animal.signLevel}" data-action="pet" data-id="${animal.id}">
            <span class="card-icon">${icon(KIND_ICON[animal.breed.kind])}</span>
            <span class="card-text"><strong>${escape(animal.name)}</strong><small>${escape(animal.breed.name)}</small></span>
            ${chip(animal.signLevel, stateIcon(animal), word)}</button></li>`;
        })
        .join("");
      return `<div class="sheet-head"><h2>${TEXT.pets} · ${escape(this.#habitat.name)}</h2>${close}</div><ul class="cards">${rows || `<li>${TEXT.noPets}</li>`}</ul>`;
    }
    const animal = this.#world.animal(sheet.id);
    if (!animal) return close;
    const back = `<button type="button" class="icon-button" data-action="back" aria-label="${TEXT.back}">${icon("pawPrint")}</button>`;
    const needs = animal.needs
      .map(
        (need) => `<li class="need" data-need="${need.id}">
          ${icon(NEED_ICON[need.id])}<span class="need-name">${NEED_NAME[need.id]}</span>
          <span class="need-status"></span>
          <span class="meter" aria-hidden="true"><span class="fill"></span></span></li>`,
      )
      .join("");
    const memorial =
      animal.state === "dead"
        ? `<p class="memorial">${escape(animal.name)} passed away${animal.cause ? `, from ${causeText(animal)}` : ""}. Every pet depends on the right food in the right amount, a clean home and the right conditions.</p>`
        : "";
    const care = animal.breed.care.map((line) => `<li>${escape(line)}</li>`).join("");
    return `<div class="sheet-head">${back}<h2>${escape(animal.name)}<small>${escape(animal.breed.fullName ?? animal.breed.name)}</small></h2>${close}</div>
      <div class="status" data-bind="status"></div>
      <div class="health"><span>${TEXT.health}</span><span class="meter" aria-hidden="true"><span class="fill" data-bind="health"></span></span><span data-bind="healthText"></span></div>
      ${memorial}
      <h3>${TEXT.needs}</h3><ul class="needs">${needs}</ul>
      <h3>${TEXT.about}</h3>
      <p class="about">${TEXT.personality}: ${animal.personality} · ${TEXT.age}: <span data-bind="age"></span> · ${escape(habitatSize(this.#habitat))}</p>
      <h3>${TEXT.careGuide}</h3><ul class="care">${care}</ul>`;
  }

  /** Updates a pet's info values in place (no redraw, so scrolling isn't lost). */
  #updatePetValues(id: string): void {
    const animal = this.#world.animal(id);
    const body = this.#el.sheetBody;
    if (!animal) return;
    const status = body.querySelector<HTMLElement>('[data-bind="status"]');
    if (status) {
      const word =
        animal.state === "unhappy" && animal.signNeed
          ? `${STATE_NAME.unhappy}: ${signWord(animal).toLowerCase()}`
          : STATE_NAME[animal.state];
      const healthy = animal.state === "healthy";
      const html = chip(
        healthy ? 0 : animal.signLevel,
        healthy ? "heart" : stateIcon(animal),
        word,
      );
      if (status.innerHTML !== html) status.innerHTML = html;
    }
    const health = body.querySelector<HTMLElement>('[data-bind="health"]');
    if (health) {
      health.style.width = `${(animal.health * 100).toFixed(1)}%`;
      health.dataset.level = animal.health < 0.25 ? "3" : animal.health < 0.6 ? "2" : "0";
    }
    const healthText = body.querySelector<HTMLElement>('[data-bind="healthText"]');
    if (healthText) healthText.textContent = `${Math.round(animal.health * 100)}%`;
    const age = body.querySelector<HTMLElement>('[data-bind="age"]');
    if (age) age.textContent = ageText(animal.age);
    for (const need of animal.needs) {
      const row = body.querySelector<HTMLElement>(`[data-need="${need.id}"]`);
      if (!row) continue;
      const word = needStatus(need);
      const statusEl = row.querySelector<HTMLElement>(".need-status");
      if (statusEl && statusEl.textContent !== word) statusEl.textContent = word;
      row.dataset.level =
        need.level === "harm"
          ? need.severity > 0.5
            ? "3"
            : "2"
          : need.level === "notice"
            ? "1"
            : "0";
      const fill = row.querySelector<HTMLElement>(".fill");
      if (fill)
        fill.style.width = `${Math.min(100, (need.value / Math.max(1, need.high)) * 100).toFixed(1)}%`;
    }
  }
}

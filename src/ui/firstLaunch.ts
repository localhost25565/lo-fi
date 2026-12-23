import { NAME_MAX, checkName } from "../../shared/nameFilter.ts";
import { LOOK_PRESETS, LOOK_SLOTS } from "../content/character.ts";
import { STARTER_KINDS } from "../content/starters.ts";
import { CHARACTER_POSES } from "../render/animation/characterAnimator.ts";
import { palette, type PaletteColor } from "../render/palette.ts";
import type { QualitySettings } from "../render/quality.ts";
import { CharacterStage } from "../render/views/characterStage.ts";
import type { Kind } from "../sim/entities/breed.ts";
import { type CharacterLook, LOOK_SLOT_IDS, type LookSlot, copyLook } from "../sim/player.ts";
import { icon } from "./icons.ts";
import { escape } from "./panel.ts";
import { KIND_ICON, LAUNCH_TEXT, NAME_TEXT } from "../text/ui.ts";

/** What the screens need from the game around them. */
export type LaunchHost = {
  quality: QualitySettings;
  /** Puts the character stage on screen (null: take it off). */
  showStage(stage: CharacterStage | null): void;
};

export type LaunchResult = { name: string; kind: Kind | null; look: CharacterLook };

type Screen = "name" | "kind" | "look";

const T = LAUNCH_TEXT;

function hexCss(id: string): string {
  const value = palette[id as PaletteColor] ?? palette.ink;
  return `#${value.toString(16).padStart(6, "0")}`;
}

/**
 * First launch, one screen at a time: the in-game name (through the name
 * filter, with friendly messages), the kind of pet the player likes best, and
 * their character. The same character screen opens again from Settings.
 * Lives in its own chunk, loaded only when needed.
 */
export class FirstLaunch {
  #host: LaunchHost;
  #root: HTMLElement;
  #stage: CharacterStage | null = null;
  #screen: Screen = "name";
  #screens: Screen[] = [];
  #name = "";
  #kind: Kind | null = null;
  #look: CharacterLook;
  #slot: LookSlot = "skin";
  #error = "";
  #editing = false;
  #resolve: ((result: LaunchResult | null) => void) | null = null;

  constructor(host: LaunchHost, parent: HTMLElement = document.body) {
    this.#host = host;
    this.#look = copyLook(LOOK_PRESETS[0] as CharacterLook);
    this.#root = document.createElement("div");
    this.#root.className = "launch";
    this.#root.addEventListener("click", (event) => this.#click(event));
    // Arrow keys spin the character too, unless a text field has focus.
    this.#root.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowLeft" ? -0.08 : event.key === "ArrowRight" ? 0.08 : 0;
      if (!step || !this.#stage || (event.target as HTMLElement).closest("input")) return;
      this.#stage.turn(step);
      event.preventDefault();
    });
    this.#root.addEventListener("submit", (event) => this.#submit(event));
    this.#root.addEventListener("input", () => {
      if (this.#error) {
        this.#error = "";
        this.#showError();
      }
    });
    parent.append(this.#root);
  }

  /**
   * First launch. `askKind` is false for a game from before first launch
   * existed (its pets are already home): then only the name and look are asked.
   */
  run(askKind: boolean, name = "", look?: CharacterLook): Promise<LaunchResult> {
    this.#screens = askKind ? ["name", "kind", "look"] : ["name", "look"];
    this.#name = name;
    if (look) this.#look = copyLook(look);
    this.#go("name");
    return new Promise((resolve) => {
      this.#resolve = (result) => {
        if (result) resolve(result);
      };
    });
  }

  /** The character screen alone (from Settings). Resolves with the new look, or null if cancelled. */
  edit(name: string, look: CharacterLook): Promise<CharacterLook | null> {
    this.#editing = true;
    this.#screens = ["look"];
    this.#name = name;
    this.#look = copyLook(look);
    this.#go("look");
    return new Promise((resolve) => {
      this.#resolve = (result) => resolve(result ? result.look : null);
    });
  }

  #finish(result: LaunchResult | null): void {
    this.#host.showStage(null);
    this.#stage?.dispose();
    this.#stage = null;
    this.#root.remove();
    this.#resolve?.(result);
  }

  #go(screen: Screen): void {
    this.#screen = screen;
    this.#error = "";
    this.#root.dataset.screen = screen;
    if (screen === "look") {
      if (!this.#stage) {
        this.#stage = new CharacterStage(this.#host.quality);
        this.#stage.setLook(this.#look);
        this.#host.showStage(this.#stage);
      }
    } else if (this.#stage) {
      this.#host.showStage(null);
      this.#stage.dispose();
      this.#stage = null;
    }
    this.#render(true);
    const first = this.#root.querySelector<HTMLElement>("input, [data-autofocus]");
    first?.focus({ preventScroll: true });
  }

  /** The character stage, while the look screen shows (main animates it). */
  get stage(): CharacterStage | null {
    return this.#stage;
  }

  #back(): void {
    const index = this.#screens.indexOf(this.#screen);
    const previous = this.#screens[index - 1];
    if (previous) this.#go(previous);
  }

  #next(): void {
    const index = this.#screens.indexOf(this.#screen);
    const next = this.#screens[index + 1];
    if (next) this.#go(next);
    else this.#finish({ name: this.#name, kind: this.#kind, look: copyLook(this.#look) });
  }

  /** Draws the screen; `enter` plays its entrance (only when the screen changes). */
  #render(enter = false): void {
    const steps = this.#screens.length;
    const index = this.#screens.indexOf(this.#screen);
    const dots =
      steps > 1
        ? `<div class="launch-dots" aria-hidden="true">${this.#screens
            .map((_, i) => `<span${i === index ? ' class="on"' : ""}></span>`)
            .join("")}</div>`
        : "";
    const back =
      index > 0
        ? `<button type="button" class="icon-button" data-action="back" aria-label="${T.back}">${icon("chevronLeft")}</button>`
        : `<span class="launch-spacer"></span>`;
    const body =
      this.#screen === "name"
        ? this.#nameScreen()
        : this.#screen === "kind"
          ? this.#kindScreen()
          : this.#lookScreen();
    const pose = this.#stage
      ? `<button type="button" class="pose-button" data-action="pose" aria-label="${T.changePose}">${icon("smile")}<span>${T.changePose}</span></button>
        <p class="visually-hidden" data-pose-status aria-live="polite"></p>`
      : "";
    this.#root.innerHTML = `${pose}<div class="launch-card${enter ? " entering" : ""}" role="dialog" aria-modal="true" aria-labelledby="launch-title">
      <div class="launch-head">${this.#editing ? "" : back}${dots}<span class="launch-spacer"></span></div>
      ${body}</div>`;
    this.#showError();
  }

  #nameScreen(): string {
    return `<form class="launch-form" data-form="name" novalidate>
      <p class="launch-kicker">${T.welcome}</p>
      <h1 id="launch-title">${T.nameTitle}</h1>
      <label class="visually-hidden" for="launch-name">${T.nameLabel}</label>
      <input id="launch-name" name="name" autocomplete="off" autocapitalize="words" spellcheck="false"
        maxlength="${NAME_MAX + 8}" enterkeyhint="next" placeholder="${T.namePlaceholder}"
        value="${escape(this.#name)}" aria-describedby="launch-name-note" />
      <p class="field-note" id="launch-name-note" aria-live="polite"></p>
      <button type="submit" class="primary">${T.continue}</button>
    </form>`;
  }

  #kindScreen(): string {
    const cards = STARTER_KINDS.map((kind) => {
      return `<li><button type="button" class="kind-card" data-action="kind" data-kind="${kind}" aria-pressed="${this.#kind === kind}">
        <span class="kind-picture">${icon(KIND_ICON[kind])}</span>
        <strong>${T.kinds[kind]}</strong></button></li>`;
    }).join("");
    return `<h1 id="launch-title">${T.kindTitle}</h1>
      <p class="launch-note">${T.kindNote}</p>
      <ul class="kind-grid">${cards}</ul>
      <button type="button" class="primary" data-action="next" ${this.#kind ? "" : "disabled"}>${T.continue}</button>`;
  }

  #lookScreen(): string {
    const look = this.#look;
    const presets = LOOK_PRESETS.map((preset, i) => {
      const same = LOOK_SLOT_IDS.every(
        (slot) =>
          preset[slot].style === look[slot].style && preset[slot].color === look[slot].color,
      );
      const swatches = (["skin", "hair", "top", "bottoms"] as const)
        .map((slot) => `<span style="background:${hexCss(preset[slot].color)}"></span>`)
        .join("");
      return `<button type="button" class="preset" data-action="preset" data-index="${i}" aria-pressed="${same}">
        <span class="preset-swatches" aria-hidden="true">${swatches}</span>${T.look(i + 1)}</button>`;
    }).join("");
    const tabs = LOOK_SLOT_IDS.map(
      (slot) =>
        `<button type="button" role="tab" data-action="slot" data-slot="${slot}" aria-selected="${slot === this.#slot}">${LOOK_SLOTS[slot].name}</button>`,
    ).join("");
    const spec = LOOK_SLOTS[this.#slot];
    const part = look[this.#slot];
    const styles =
      spec.styles.length > 1
        ? `<h3>${T.style}</h3><div class="chips" role="group" aria-label="${T.style}">${spec.styles
            .map(
              (style) =>
                `<button type="button" class="choice-chip" data-action="style" data-id="${style.id}" aria-pressed="${style.id === part.style}">${escape(style.name)}</button>`,
            )
            .join("")}</div>`
        : "";
    // Nothing worn: no color to pick.
    const colors =
      part.style === "none"
        ? ""
        : `<h3>${T.color}</h3><div class="swatches" role="group" aria-label="${T.color}">${spec.colors
            .map(
              (color) =>
                `<button type="button" class="swatch" data-action="color" data-id="${color.id}" aria-pressed="${color.id === part.color}" aria-label="${escape(color.name)}" title="${escape(color.name)}" style="--swatch:${hexCss(color.id)}">${icon("check")}</button>`,
            )
            .join("")}</div>`;
    const done = this.#editing
      ? `<div class="launch-footer launch-actions"><button type="button" class="secondary" data-action="cancel">${T.cancel}</button><button type="button" class="primary" data-action="next" data-autofocus>${T.save}</button></div>`
      : `<div class="launch-footer"><button type="button" class="primary" data-action="next">${T.done}</button></div>`;
    return `<h1 id="launch-title">${T.customizeTitle}</h1>
      <p class="launch-note">${T.customizeNote}</p>
      <h3>${T.looks}</h3><div class="presets">${presets}</div>
      <div class="segmented slot-tabs" role="tablist">${tabs}</div>
      <div class="slot-panel" role="tabpanel">${styles}${colors}</div>
      ${done}`;
  }

  #showError(): void {
    const note = this.#root.querySelector<HTMLElement>("#launch-name-note");
    const input = this.#root.querySelector<HTMLInputElement>("#launch-name");
    if (!note || !input) return;
    note.innerHTML = this.#error
      ? `${icon("alert")}<strong class="error">${escape(this.#error)}</strong>`
      : T.nameNote;
    input.setAttribute("aria-invalid", String(Boolean(this.#error)));
  }

  #submit(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (form.dataset.form !== "name") return;
    const input = form.elements.namedItem("name") as HTMLInputElement | null;
    const check = checkName(input?.value ?? "");
    if (!check.ok) {
      this.#error = NAME_TEXT[check.reason];
      this.#showError();
      input?.focus();
      return;
    }
    this.#name = check.name;
    this.#next();
  }

  #click(event: MouseEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id ?? "";
    if (action === "back") this.#back();
    else if (action === "next") this.#next();
    else if (action === "cancel") this.#finish(null);
    else if (action === "pose") this.#nextPose();
    else if (action === "kind") {
      this.#kind = target.dataset.kind as Kind;
      this.#render();
      this.#root.querySelector<HTMLElement>("[data-action=next]")?.focus({ preventScroll: true });
    } else if (action === "preset") {
      const preset = LOOK_PRESETS[Number(target.dataset.index)];
      if (preset) this.#setLook(copyLook(preset));
    } else if (action === "slot") {
      this.#slot = target.dataset.slot as LookSlot;
      this.#render();
      this.#root.querySelector<HTMLElement>(`[data-slot="${this.#slot}"]`)?.focus();
    } else if (action === "style" || action === "color") {
      const look = copyLook(this.#look);
      look[this.#slot][action === "style" ? "style" : "color"] = id;
      this.#setLook(look);
      this.#root
        .querySelector<HTMLElement>(`[data-action="${action}"][data-id="${id}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  /** The next pose in turn (and says which, for screen readers). */
  #nextPose(): void {
    if (!this.#stage) return;
    const index = CHARACTER_POSES.indexOf(this.#stage.pose);
    const pose = CHARACTER_POSES[(index + 1) % CHARACTER_POSES.length] ?? "relaxed";
    this.#stage.setPose(pose);
    const status = this.#root.querySelector("[data-pose-status]");
    if (status) status.textContent = T.poses[pose];
  }

  #setLook(look: CharacterLook): void {
    this.#look = look;
    this.#stage?.setLook(look);
    const scroll = this.#root.querySelector(".launch-card")?.scrollTop ?? 0;
    this.#render();
    const card = this.#root.querySelector(".launch-card");
    if (card) card.scrollTop = scroll;
  }
}

import { NAME_MAX, type NameCheck } from "../../shared/nameFilter.ts";
import type { QualityLevel } from "../render/quality.ts";
import { cue } from "../audio/cue.ts";
import { checkForUpdate, updateState } from "../pwa/update.ts";
import type { Settings, TextSize } from "../save/settings.ts";
import { ask } from "./ask.ts";
import { icon } from "./icons.ts";
import { type Panel, escape } from "./panel.ts";
import { isTouch } from "./touch.ts";
import { LAUNCH_TEXT, NAME_TEXT, ONLINE_TEXT, TEXT } from "../text/ui.ts";

export type SettingsContext = {
  settings(): Settings;
  /** Saves and applies new settings. */
  change(settings: Settings): void;
  toast(message: string): void;
  startOver(): void;
  /** Saves and opens the game again (into the new version, if one is waiting). */
  restart(): void;
  /** The player's in-game name, and renaming through the name filter. */
  playerName(): string;
  rename(name: string): NameCheck;
  /** Opens the character screen. */
  editCharacter(): void;
  /** Starts the tour again. */
  replayTour(): void;
  /** Whether the game's server can be reached (the online account shows only then). */
  onlineAvailable(): boolean;
  /** Opens the online account (link a device, blocked players, delete account). */
  onlineAccount(): void;
};

function segmented<T extends string>(
  action: string,
  current: T,
  options: readonly (readonly [T, string])[],
): string {
  return `<div class="segmented">${options
    .map(
      ([value, label]) =>
        `<button type="button" data-action="${action}" data-value="${value}" aria-pressed="${value === current}">${label}</button>`,
    )
    .join("")}</div>`;
}

/** A volume slider (0 to 10), labelled for screen readers with its value in words. */
function slider(name: "music" | "effects", label: string, value: number): string {
  const steps = Math.round(value * 10);
  return `<label class="slider"><span>${label}</span>
    <input type="range" name="${name}" data-input="volume" min="0" max="10" step="1" value="${steps}" aria-valuetext="${steps === 0 ? TEXT.off : `${steps * 10}%`}" />
  </label>`;
}

/** This device's settings (kept apart from the save): graphics, sound, reduce motion, text size. */
export class SettingsPanel implements Panel {
  #ctx: SettingsContext;
  #nameError = "";

  constructor(ctx: SettingsContext) {
    this.#ctx = ctx;
  }

  signature(): string {
    // Volumes are left out: redrawing would drop a slider from under the finger.
    const { music: _music, effects: _effects, ...rest } = this.#ctx.settings();
    return `${JSON.stringify(rest)}:${this.#ctx.playerName()}:${this.#nameError}:${this.#ctx.onlineAvailable()}:${updateState()}`;
  }

  render(): string {
    const s = this.#ctx.settings();
    const close = `<button type="button" class="icon-button" data-action="close" aria-label="${TEXT.close}">${icon("x")}</button>`;
    const motion = s.reduceMotion === null ? "system" : s.reduceMotion ? "on" : "off";
    // Only touch screens have the joystick.
    const stick = isTouch()
      ? `<h3>${TEXT.stickSide}</h3>
      ${segmented("set-stick", s.stick, [
        ["left", TEXT.left],
        ["right", TEXT.right],
      ] as const)}`
      : "";
    const note = this.#nameError
      ? `<strong class="error">${escape(this.#nameError)}</strong>`
      : LAUNCH_TEXT.nameNote;
    return `<div class="sheet-head"><h2>${TEXT.settings}</h2>${close}</div>
      <h3>${LAUNCH_TEXT.character}</h3>
      <form class="rename" data-form="player-name" novalidate>
        <input name="name" data-keep="player-name" autocomplete="off" maxlength="${NAME_MAX + 8}" enterkeyhint="done" value="${escape(this.#ctx.playerName())}" aria-label="${LAUNCH_TEXT.playerName}" aria-invalid="${Boolean(this.#nameError)}" />
        <button type="submit" class="primary small">${TEXT.save}</button>
      </form>
      <p class="field-note">${note}</p>
      <button type="button" class="card" data-action="edit-character">
        <span class="card-icon">${icon("userRound")}</span>
        <span class="card-text"><strong>${LAUNCH_TEXT.editCharacter}</strong></span>${icon("chevronRight")}</button>
      <button type="button" class="card" data-action="replay-tour">
        <span class="card-icon">${icon("rotateCcw")}</span>
        <span class="card-text"><strong>${LAUNCH_TEXT.replayTour}</strong></span>${icon("chevronRight")}</button>
      ${
        this.#ctx.onlineAvailable()
          ? `<button type="button" class="card" data-action="online-account">
        <span class="card-icon">${icon("users")}</span>
        <span class="card-text"><strong>${ONLINE_TEXT.account}</strong></span>${icon("chevronRight")}</button>`
          : ""
      }
      <h3>${TEXT.graphics}</h3>
      ${segmented("set-graphics", s.graphics ?? "auto", [
        ["auto", TEXT.auto],
        ["low", TEXT.low],
        ["high", TEXT.high],
      ] as const)}
      <h3>${TEXT.sound}</h3>
      ${slider("music", TEXT.music, s.music)}
      ${slider("effects", TEXT.effects, s.effects)}
      <p class="field-note">${TEXT.soundNote}</p>
      <h3>${TEXT.textSize}</h3>
      ${segmented("set-text", s.text, [
        ["default", TEXT.textDefault],
        ["large", TEXT.textLarge],
        ["larger", TEXT.textLarger],
      ] as const)}
      <h3>${TEXT.reduceMotion}</h3>
      ${segmented("set-motion", motion, [
        ["system", TEXT.system],
        ["on", TEXT.on],
        ["off", TEXT.off],
      ] as const)}
      ${stick}
      ${this.#updates()}
      <p class="field-note">${TEXT.saved}</p>
      <button type="button" class="danger" data-action="start-over">${TEXT.startOver}</button>
      <p class="field-note"><a class="text-link" href="./privacy.html" target="_blank" rel="noopener">${TEXT.privacy}</a></p>`;
  }

  /** Looking for a new version. Dev builds have no service worker, so nothing to check. */
  #updates(): string {
    if (process.env.NODE_ENV !== "production") return "";
    const state = updateState();
    const { title, note } = TEXT.update[state];
    return `<h3>${TEXT.updates}</h3>
      <button type="button" class="card" data-action="update" aria-busy="${state === "checking"}">
        <span class="card-icon">${icon("refreshCw")}</span>
        <span class="card-text" aria-live="polite"><strong>${title}</strong>${note ? `<small>${note}</small>` : ""}</span></button>`;
  }

  click(target: HTMLElement): boolean {
    const value = target.dataset.value;
    const settings = { ...this.#ctx.settings() };
    switch (target.dataset.action) {
      case "set-graphics":
        settings.graphics = value === "auto" ? null : (value as QualityLevel);
        this.#ctx.change(settings);
        return true;
      case "set-text":
        settings.text = (value ?? "default") as TextSize;
        this.#ctx.change(settings);
        return true;
      case "set-motion":
        settings.reduceMotion = value === "system" ? null : value === "on";
        this.#ctx.change(settings);
        return true;
      case "set-stick":
        settings.stick = value === "right" ? "right" : "left";
        this.#ctx.change(settings);
        return true;
      case "edit-character":
        this.#ctx.editCharacter();
        return true;
      case "replay-tour":
        this.#ctx.replayTour();
        return true;
      case "online-account":
        this.#ctx.onlineAccount();
        return true;
      case "update":
        if (updateState() === "ready") this.#ctx.restart();
        else void checkForUpdate();
        return true;
      case "start-over":
        void ask(TEXT.startOverConfirm).then((yes) => {
          if (yes) this.#ctx.startOver();
        });
        return true;
    }
    return false;
  }

  /** A slider moved: the volume changes at once (with a tap to hear the effects level). */
  input(target: HTMLInputElement, done: boolean): void {
    if (target.dataset.input !== "volume") return;
    const level = Math.round(Number(target.value)) / 10;
    const settings = { ...this.#ctx.settings() };
    if (target.name === "music") settings.music = level;
    else if (target.name === "effects") settings.effects = level;
    else return;
    target.setAttribute("aria-valuetext", level === 0 ? TEXT.off : `${Math.round(level * 100)}%`);
    this.#ctx.change(settings);
    if (done && target.name === "effects") cue("tap");
  }

  submit(form: HTMLFormElement): void {
    if (form.dataset.form !== "player-name") return;
    const input = form.elements.namedItem("name") as HTMLInputElement | null;
    const check = this.#ctx.rename(input?.value ?? "");
    this.#nameError = check.ok ? "" : NAME_TEXT[check.reason];
    if (check.ok) {
      if (input) input.value = check.name;
      this.#ctx.toast(LAUNCH_TEXT.nameSaved);
    }
  }
}

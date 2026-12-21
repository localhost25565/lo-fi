import type { QualityLevel } from "../render/quality.ts";
import type { Settings } from "../save/settings.ts";
import { icon } from "./icons.ts";
import type { Panel } from "./panel.ts";
import { TEXT } from "./text.ts";

export type SettingsContext = {
  settings(): Settings;
  /** Saves and applies new settings. */
  change(settings: Settings): void;
  toast(message: string): void;
  startOver(): void;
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

/** This device's settings (kept apart from the save): graphics, sound, reduce motion. */
export class SettingsPanel implements Panel {
  #ctx: SettingsContext;

  constructor(ctx: SettingsContext) {
    this.#ctx = ctx;
  }

  signature(): string {
    return JSON.stringify(this.#ctx.settings());
  }

  render(): string {
    const s = this.#ctx.settings();
    const close = `<button type="button" class="icon-button" data-action="close" aria-label="${TEXT.close}">${icon("x")}</button>`;
    const motion = s.reduceMotion === null ? "system" : s.reduceMotion ? "on" : "off";
    return `<div class="sheet-head"><h2>${TEXT.settings}</h2>${close}</div>
      <h3>${TEXT.graphics}</h3>
      ${segmented("set-graphics", s.graphics ?? "auto", [
        ["auto", TEXT.auto],
        ["low", TEXT.low],
        ["medium", TEXT.medium],
        ["high", TEXT.high],
      ] as const)}
      <h3>${TEXT.sound}</h3>
      ${segmented("set-sound", s.sound ? "on" : "off", [
        ["on", TEXT.on],
        ["off", TEXT.off],
      ] as const)}
      <h3>${TEXT.reduceMotion}</h3>
      ${segmented("set-motion", motion, [
        ["system", TEXT.system],
        ["on", TEXT.on],
        ["off", TEXT.off],
      ] as const)}
      <p class="field-note">${TEXT.saved}</p>
      <button type="button" class="danger" data-action="start-over">${TEXT.startOver}</button>`;
  }

  click(target: HTMLElement): boolean {
    const value = target.dataset.value;
    const settings = { ...this.#ctx.settings() };
    switch (target.dataset.action) {
      case "set-graphics":
        settings.graphics = value === "auto" ? null : (value as QualityLevel);
        this.#ctx.change(settings);
        this.#ctx.toast(TEXT.graphicsReload);
        return true;
      case "set-sound":
        settings.sound = value === "on";
        this.#ctx.change(settings);
        return true;
      case "set-motion":
        settings.reduceMotion = value === "system" ? null : value === "on";
        this.#ctx.change(settings);
        return true;
      case "start-over":
        if (confirm(TEXT.startOverConfirm)) this.#ctx.startOver();
        return true;
    }
    return false;
  }
}

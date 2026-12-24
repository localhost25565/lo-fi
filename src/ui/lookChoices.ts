import type { ColorOption, PartOption } from "../content/character.ts";
import { palette, type PaletteColor } from "../render/palette.ts";
import { LAUNCH_TEXT } from "../text/ui.ts";
import { icon } from "./icons.ts";
import { escape } from "./panel.ts";

/**
 * The choices both customization screens are made of (the player's character
 * and a pet): starting looks, style chips and color swatches. Markup only;
 * each screen listens for its own `data-action`s.
 */

const T = LAUNCH_TEXT;

export function hexCss(id: string): string {
  const value = palette[id as PaletteColor] ?? palette.ink;
  return `#${value.toString(16).padStart(6, "0")}`;
}

/** Whether a color is so pale that its check mark must be dark to show. */
function pale(id: string): boolean {
  const value = palette[id as PaletteColor] ?? 0;
  const [r, g, b] = [value >> 16, (value >> 8) & 255, value & 255];
  return 0.3 * r + 0.59 * g + 0.11 * b > 190;
}

/** A whole look to start from, with a few of its colors beside its name. */
export function presetButton(
  index: number,
  name: string,
  colors: readonly string[],
  chosen: boolean,
): string {
  const swatches = colors
    .map((color) => `<span style="background:${hexCss(color)}"></span>`)
    .join("");
  return `<button type="button" class="preset" data-action="preset" data-index="${index}" aria-pressed="${chosen}">
        <span class="preset-swatches" aria-hidden="true">${swatches}</span>${escape(name)}</button>`;
}

/** Style chips. `slot` says which part they're for, when a screen shows several. */
export function styleChips(styles: readonly PartOption[], chosen: string, slot = ""): string {
  return `<div class="chips" role="group" aria-label="${T.style}">${styles
    .map(
      (style) =>
        `<button type="button" class="choice-chip" data-action="style" data-slot="${slot}" data-id="${style.id}" aria-pressed="${style.id === chosen}">${escape(style.name)}</button>`,
    )
    .join("")}</div>`;
}

/** Color swatches. `without` adds one for going without it at all (its label). */
export function colorSwatches(
  colors: readonly ColorOption[],
  chosen: string | null,
  options: { slot?: string; label?: string; without?: string } = {},
): string {
  const { slot = "", label = T.color, without } = options;
  const none = without
    ? `<button type="button" class="swatch without" data-action="without" data-slot="${slot}" data-id="none" aria-pressed="${chosen === null}" aria-label="${escape(without)}" title="${escape(without)}"></button>`
    : "";
  return `<div class="swatches" role="group" aria-label="${escape(label)}">${none}${colors
    .map(
      (color) =>
        `<button type="button" class="swatch${pale(color.id) ? " pale" : ""}" data-action="color" data-slot="${slot}" data-id="${color.id}" aria-pressed="${color.id === chosen}" aria-label="${escape(color.name)}" title="${escape(color.name)}" style="--swatch:${hexCss(color.id)}">${icon("check")}</button>`,
    )
    .join("")}</div>`;
}

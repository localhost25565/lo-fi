/**
 * A sheet's content that lives in its own chunk (the shop, settings), loaded
 * the first time it's opened. The HUD draws it when its signature changes and
 * passes it taps and form submits.
 */
export interface Panel {
  /** Changes whenever the panel needs drawing again. */
  signature(): string;
  /** The sheet's inner HTML. */
  render(): string;
  /** A tap on an element with `data-action` inside the panel. True if it handled it. */
  click(target: HTMLElement): boolean;
  /** An input inside the panel changed (`done` once it's let go): sliders. No redraw follows. */
  input?(target: HTMLInputElement, done: boolean): void;
  /** A form inside the panel was submitted. */
  submit?(form: HTMLFormElement): void;
  /** The sheet was just opened (to start from its first view). */
  opened?(): void;
}

export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

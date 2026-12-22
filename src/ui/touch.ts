/** Phones and tablets: fingers are the main way to point (style.css shows the joystick by the same test). */
export function isTouch(): boolean {
  return matchMedia("(pointer: coarse)").matches;
}

/**
 * Phone-sized screens, either way up: sheets dock to the bottom edge and the
 * bigger panels are whole pages (style.css, "Phones", uses the same test).
 */
export function isCompact(): boolean {
  return matchMedia("(max-width: 759px), (max-height: 520px)").matches;
}

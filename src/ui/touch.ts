/** Phones and tablets: fingers are the main way to point (style.css shows the joystick by the same test). */
export function isTouch(): boolean {
  return matchMedia("(pointer: coarse)").matches;
}

/**
 * Phones, either way up, and upright tablets: short panels are sheets on the
 * bottom edge. Wider screens have room for a side panel next to the game
 * (style.css, "Phones", uses the same test).
 */
export function isCompact(): boolean {
  return matchMedia("(max-width: 959px), (max-height: 520px)").matches;
}

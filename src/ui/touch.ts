/** Phones and tablets: fingers are the main way to point (style.css shows the joystick by the same test). */
export function isTouch(): boolean {
  return matchMedia("(pointer: coarse)").matches;
}

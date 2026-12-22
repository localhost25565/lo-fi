/** How far down (px) a slow drag has to go to close the sheet. */
const CLOSE_AT = 90;
/** A quick flick (px per ms) closes it from anywhere. */
const FLICK = 0.5;
/** Movement before a press counts as a drag, so taps on the header's buttons still work. */
const SLOP = 6;

/**
 * Lets a docked sheet be pulled down to close, by its header (`handle`, a
 * selector inside it, looked up at each press since the content is redrawn).
 * Let go too early and it springs back.
 */
export function dragToClose(
  sheet: HTMLElement,
  handle: string,
  allowed: () => boolean,
  close: () => void,
): void {
  let id: number | null = null;
  let startY = 0;
  let startTime = 0;
  let moved = 0;
  let dragging = false;

  sheet.addEventListener("pointerdown", (event) => {
    if (id !== null || !event.isPrimary || !allowed()) return;
    if (!(event.target as HTMLElement).closest(handle)) return;
    id = event.pointerId;
    startY = event.clientY;
    startTime = event.timeStamp;
    moved = 0;
    dragging = false;
  });
  sheet.addEventListener("pointermove", (event) => {
    if (event.pointerId !== id) return;
    moved = Math.max(0, event.clientY - startY);
    if (!dragging && moved > SLOP) {
      dragging = true;
      sheet.setPointerCapture(event.pointerId);
      sheet.style.transition = "none";
    }
    if (dragging) sheet.style.transform = `translateY(${moved}px)`;
  });
  const end = (event: PointerEvent) => {
    if (event.pointerId !== id) return;
    id = null;
    if (!dragging) return;
    dragging = false;
    // From where the finger left it, the stylesheet's transition finishes the move.
    sheet.style.transition = "";
    void sheet.offsetHeight;
    sheet.style.transform = "";
    const speed = moved / Math.max(1, event.timeStamp - startTime);
    if (event.type === "pointerup" && (moved > CLOSE_AT || speed > FLICK)) close();
  };
  sheet.addEventListener("pointerup", end);
  sheet.addEventListener("pointercancel", end);
}

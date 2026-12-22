import type { World } from "../sim/world.ts";
import { icon } from "./icons.ts";
import { escape } from "./panel.ts";
import { HABITAT_ICON, ONLINE_TEXT } from "../text/ui.ts";

export type VisitActions = {
  /** Shows one of the friend's habitats. */
  open(habitatId: string): void;
  leave(): void;
};

/**
 * Visiting a friend's home, read only: a bar with whose home it is, their
 * habitats to look at, and Leave. No tools: nothing of theirs can be changed.
 */
export class VisitBar {
  #root: HTMLElement;

  constructor(parent: HTMLElement, guest: World, name: string, actions: VisitActions) {
    const root = document.createElement("div");
    root.className = "visit-bar";
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", ONLINE_TEXT.visiting(name));
    const habitats = guest.habitats
      .map(
        (h, i) =>
          `<button type="button" class="choice-chip" data-habitat="${escape(h.id)}" aria-pressed="${i === 0}">${icon(HABITAT_ICON[h.kind])}<span>${escape(h.name)}</span></button>`,
      )
      .join("");
    root.innerHTML = `<div class="visit-head"><strong>${icon("house")}<span>${escape(ONLINE_TEXT.visiting(name))}</span></strong>
      <button type="button" class="primary small" data-action="leave">${icon("logOut")}<span>${ONLINE_TEXT.leave}</span></button></div>
      ${guest.habitats.length > 1 ? `<div class="chips">${habitats}</div>` : ""}`;
    root.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("button");
      if (!target) return;
      if (target.dataset.action === "leave") actions.leave();
      const id = target.dataset.habitat;
      if (id) {
        for (const chip of root.querySelectorAll<HTMLElement>("[data-habitat]")) {
          chip.setAttribute("aria-pressed", String(chip === target));
        }
        actions.open(id);
      }
    });
    parent.append(root);
    this.#root = root;
  }

  dispose(): void {
    this.#root.remove();
  }
}

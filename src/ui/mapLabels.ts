import { type Camera, Vector3 } from "three";
import type { HomeMapView } from "../render/views/homeMapView.ts";
import type { World } from "../sim/world.ts";
import { icon } from "./icons.ts";
import { escape } from "./panel.ts";
import { HABITAT_ICON, TEXT } from "../text/ui.ts";

const point = new Vector3();
const anchor = new Vector3();

type Label = { element: HTMLButtonElement; key: string };

/**
 * Labels on the home map: each habitat's name over its cell, with a sign when
 * its pets need care (an icon and a word, never color alone), and a + button on
 * each free cell when a new habitat is ready to add. They're buttons, so the
 * map works with a keyboard and screen readers too.
 */
export class MapLabels {
  #root: HTMLElement;
  #labels = new Map<string, Label>();

  constructor(parent: HTMLElement, onPick: (key: string) => void) {
    this.#root = document.createElement("div");
    this.#root.className = "map-labels";
    this.#root.hidden = true;
    this.#root.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>("[data-key]");
      if (button?.dataset.key) onPick(button.dataset.key);
    });
    parent.append(this.#root);
  }

  set visible(on: boolean) {
    this.#root.hidden = !on;
  }

  #label(key: string): Label {
    let label = this.#labels.get(key);
    if (!label) {
      const element = document.createElement("button");
      element.type = "button";
      element.dataset.key = key;
      element.hidden = true;
      this.#root.append(element);
      label = { element, key: "" };
      this.#labels.set(key, label);
    }
    return label;
  }

  update(world: World, map: HomeMapView, camera: Camera, width: number, height: number): void {
    const seen = new Set<string>();
    const place = (label: Label, at: Vector3) => {
      point.copy(at).project(camera);
      const x = (point.x * 0.5 + 0.5) * width;
      const y = (-point.y * 0.5 + 0.5) * height;
      label.element.hidden = point.z >= 1;
      label.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    };
    for (const habitat of world.habitats) {
      const key = `h:${habitat.id}`;
      seen.add(key);
      const label = this.#label(key);
      const level = Math.min(3, habitat.attention);
      const sign =
        level >= 3
          ? `<span class="chip level-3">${icon("heartPulse")}<span>A pet is unwell</span></span>`
          : level === 2
            ? `<span class="chip level-2">${icon("alert")}<span>${TEXT.needsCare}</span></span>`
            : "";
      const content = `${level}:${habitat.name}:${habitat.kind}`;
      if (content !== label.key) {
        label.key = content;
        label.element.className = `map-label attention-${level}`;
        label.element.innerHTML = `<span class="map-name">${icon(HABITAT_ICON[habitat.kind])}<span>${escape(habitat.name)}</span></span>${sign}`;
        label.element.setAttribute(
          "aria-label",
          `${habitat.name}${level >= 2 ? `: ${level >= 3 ? "a pet is unwell" : "needs care"}` : ""}. Open`,
        );
      }
      const at = map.labelPoint(habitat.id, anchor);
      if (at) place(label, at);
    }
    for (const { cell, mesh } of map.addCells) {
      const key = `a:${cell.q},${cell.r}`;
      seen.add(key);
      const label = this.#label(key);
      if (!label.key) {
        label.key = "add";
        label.element.className = "map-add";
        label.element.innerHTML = icon("plus");
        label.element.setAttribute("aria-label", TEXT.addHabitat);
      }
      place(label, anchor.copy(mesh.position).setY(0.3));
    }
    for (const [key, label] of this.#labels) {
      if (!seen.has(key)) {
        label.element.remove();
        this.#labels.delete(key);
      }
    }
  }
}

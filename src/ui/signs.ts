import { type Camera, Vector3 } from "three";
import type { HabitatView } from "../render/views/habitatView.ts";
import { icon } from "./icons.ts";
import { NEED_ICON, signWord } from "../text/ui.ts";

type Bubble = { element: HTMLElement; key: string };

const point = new Vector3();
/** Bubbles placed so far this frame, to nudge overlapping ones apart (reused, no garbage). */
const placed = new Float32Array(32);

/**
 * Simple signs on or near each pet: a bubble above it with an icon and a word
 * ("Getting hungry", "Overfed", "Sick"), growing louder as things get worse
 * (a ring, then a pulse). Never color alone. Positions update every frame
 * without making garbage; the bubble's content only changes when the sign does.
 */
export class SignLayer {
  #root: HTMLElement;
  #bubbles = new Map<string, Bubble>();

  constructor(parent: HTMLElement) {
    this.#root = document.createElement("div");
    this.#root.className = "signs";
    parent.append(this.#root);
  }

  update(view: HabitatView | null, camera: Camera, width: number, height: number): void {
    if (!view) return;
    let count = 0;
    for (const animalView of view.animals) {
      const animal = animalView.animal;
      let bubble = this.#bubbles.get(animal.id);
      if (!bubble) {
        const element = document.createElement("div");
        element.className = "sign";
        // Hidden until it has something to say (an empty bubble showed as a white square at 0, 0).
        element.hidden = true;
        this.#root.append(element);
        bubble = { element, key: "" };
        this.#bubbles.set(animal.id, bubble);
      }
      const level = animal.state === "dead" ? 0 : animal.signLevel;
      const key =
        level === 0 ? "" : `${level}:${animal.state}:${animal.signNeed}:${signWord(animal)}`;
      if (key !== bubble.key) {
        bubble.key = key;
        bubble.element.hidden = level === 0;
        if (level > 0) {
          const sick = animal.state === "sick" || animal.state === "dying";
          const iconName =
            sick && (animal.state === "dying" || !animal.signNeed)
              ? "heartPulse"
              : animal.signNeed
                ? NEED_ICON[animal.signNeed]
                : "heartPulse";
          bubble.element.className = `sign level-${level}`;
          bubble.element.innerHTML = `${icon(iconName)}<span>${signWord(animal)}</span>`;
          bubble.element.setAttribute("aria-label", `${animal.name}: ${signWord(animal)}`);
        }
      }
      if (level === 0) continue;
      const mesh = animalView.mesh;
      point.set(mesh.position.x, mesh.position.y + animalView.height * 1.05, mesh.position.z);
      view.content.localToWorld(point);
      point.project(camera);
      const visible = point.z < 1;
      const x = (point.x * 0.5 + 0.5) * width;
      let y = (-point.y * 0.5 + 0.5) * height;
      // Pets side by side: stack their bubbles instead of hiding one behind the other.
      for (let i = 0; i < count; i++) {
        if (
          Math.abs((placed[i * 2] ?? 0) - x) < 90 &&
          Math.abs((placed[i * 2 + 1] ?? 0) - y) < 30
        ) {
          y = (placed[i * 2 + 1] ?? y) - 32;
          i = -1;
        }
      }
      if (count < placed.length / 2) {
        placed[count * 2] = x;
        placed[count * 2 + 1] = y;
        count++;
      }
      bubble.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      bubble.element.style.visibility = visible ? "visible" : "hidden";
    }
  }

  /** Removes every bubble (when the habitat on screen changes). */
  clear(): void {
    for (const bubble of this.#bubbles.values()) bubble.element.remove();
    this.#bubbles.clear();
  }
}

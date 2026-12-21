import type { HabitatKind, HabitatPreset } from "../../sim/habitats/habitat.ts";

/**
 * Habitat layouts with simple placeholder decor (build mode comes later).
 * Positions in meters from the floor's center at the preset's own size; +z is
 * the open front. A bigger size spreads the layout out to fit. Tank gear
 * (heater, filter) is drawn from what the tank has, not listed here.
 */

export const backyard: HabitatPreset = {
  id: "backyard",
  kind: "yard",
  name: "Backyard",
  size: "yard90",
  width: 10,
  depth: 9,
  height: 1.2,
  rest: { x: -3, y: 0, z: -2.4 },
  decor: [
    { item: "dogHouse", x: -3, z: -3.4, turn: 0.15 },
    { item: "waterBowl", x: -1.6, z: -3.2 },
    { item: "tree", x: 3.2, z: -3.1, scale: 1.1 },
    { item: "bush", x: 4.1, z: -1.5 },
    { item: "bush", x: -4.2, z: 0.8, scale: 0.8 },
    { item: "rock", x: 3.6, z: 2.6 },
    { item: "ball", x: 1.2, z: 1.4 },
  ],
};

export const livingRoom: HabitatPreset = {
  id: "livingRoom",
  kind: "house",
  name: "Living room",
  size: "room30",
  width: 6,
  depth: 5,
  height: 2.6,
  rest: { x: -0.9, y: 0, z: -1.7 },
  decor: [
    { item: "catBed", x: -0.9, z: -1.8 },
    { item: "catTree", x: 2.2, z: -1.7 },
    { item: "litterBox", x: -2.4, z: -1.8 },
    { item: "waterBowl", x: 0.6, z: -2.0, scale: 0.6 },
    { item: "rug", x: 0, z: 0.2 },
    { item: "window", x: 0.3, z: -2.5, y: 1.3 },
    { item: "plant", x: -2.6, z: 1.6 },
  ],
};

export const aviary: HabitatPreset = {
  id: "aviary",
  kind: "cage",
  name: "Aviary",
  size: "cage1",
  width: 1.25,
  depth: 0.85,
  height: 1.5,
  rest: { x: 0.1, y: 1.12, z: -0.2 },
  perches: [
    { x: 0.1, y: 1.12, z: -0.2, length: 0.9 },
    { x: -0.3, y: 0.75, z: 0.12, length: 0.5 },
    { x: 0.35, y: 0.45, z: -0.05, length: 0.45 },
  ],
  decor: [
    { item: "seedDish", x: -0.35, z: 0.2 },
    { item: "waterDish", x: 0.38, z: 0.22 },
    { item: "swing", x: -0.15, z: 0.0, y: 1.32 },
    { item: "ladder", x: 0.5, z: -0.25 },
  ],
};

export const bettaBowl: HabitatPreset = {
  id: "bettaBowl",
  kind: "tank",
  name: "Betta bowl",
  size: "bowl5",
  width: 0.36,
  depth: 0.36,
  height: 0.3,
  rest: { x: 0.04, y: 0.06, z: -0.05 },
  decor: [
    { item: "plant", x: 0.06, z: -0.07, scale: 0.16 },
    { item: "rock", x: -0.06, z: 0.04, scale: 0.12 },
  ],
};

export const goldfishTank: HabitatPreset = {
  id: "goldfishTank",
  kind: "tank",
  name: "Goldfish tank",
  size: "tank125",
  width: 1.83,
  depth: 0.46,
  height: 0.53,
  rest: { x: -0.55, y: 0.1, z: -0.05 },
  decor: [
    { item: "plant", x: -0.65, z: -0.12, scale: 0.28 },
    { item: "plant", x: 0.7, z: -0.1, scale: 0.22 },
    { item: "rock", x: 0.35, z: -0.08, scale: 0.3 },
    { item: "rock", x: -0.25, z: 0.06, scale: 0.18 },
    { item: "driftwood", x: 0.05, z: -0.12, scale: 0.8 },
  ],
};

/** Every preset, by id (saves store the id, never the layout). */
export const PRESETS: Readonly<Record<string, HabitatPreset>> = Object.fromEntries(
  [backyard, livingRoom, aviary, bettaBowl, goldfishTank].map((preset) => [preset.id, preset]),
);

/** The layout a new habitat of each kind starts from, and the name it gets. */
export const NEW_HABITAT: Readonly<Record<HabitatKind, { preset: string; name: string }>> = {
  house: { preset: "livingRoom", name: "Room" },
  yard: { preset: "backyard", name: "Yard" },
  cage: { preset: "aviary", name: "Cage" },
  tank: { preset: "bettaBowl", name: "Tank" },
};

export function preset(id: string): HabitatPreset {
  const found = PRESETS[id];
  if (!found) throw new Error(`No habitat preset ${id}`);
  return found;
}

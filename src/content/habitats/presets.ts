import type { HabitatSpec } from "../../sim/habitats/habitat.ts";
import { tankSize } from "./tanks.ts";

/**
 * Starting habitat layouts with simple placeholder decor (build mode comes
 * later). Positions in meters from the floor's center; +z is the open front.
 */

export const backyard: HabitatSpec = {
  name: "Backyard",
  size: 90,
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

export const livingRoom: HabitatSpec = {
  name: "Living room",
  size: 30,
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

export const aviary: HabitatSpec = {
  name: "Aviary",
  size: 1.06,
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

const bowl = tankSize("bowl5");
export const bettaBowl: HabitatSpec = {
  name: "Betta bowl",
  size: bowl.gallons,
  width: bowl.width,
  depth: bowl.depth,
  height: bowl.height,
  rest: { x: 0.04, y: 0.06, z: -0.05 },
  decor: [
    { item: "plant", x: 0.06, z: -0.07, scale: 0.16 },
    { item: "rock", x: -0.06, z: 0.04, scale: 0.12 },
    { item: "heater", x: -0.07, z: -0.1 },
    { item: "filter", x: 0.1, z: -0.06, scale: 0.55 },
  ],
};

const big = tankSize("tank125");
export const goldfishTank: HabitatSpec = {
  name: "Goldfish tank",
  size: big.gallons,
  width: big.width,
  depth: big.depth,
  height: big.height,
  rest: { x: -0.55, y: 0.1, z: -0.05 },
  decor: [
    { item: "plant", x: -0.65, z: -0.12, scale: 0.28 },
    { item: "plant", x: 0.7, z: -0.1, scale: 0.22 },
    { item: "rock", x: 0.35, z: -0.08, scale: 0.3 },
    { item: "rock", x: -0.25, z: 0.06, scale: 0.18 },
    { item: "driftwood", x: 0.05, z: -0.12, scale: 0.8 },
    { item: "filter", x: 0.82, z: -0.18 },
  ],
};

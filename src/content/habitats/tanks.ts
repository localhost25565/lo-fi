import type { TankSize } from "../../sim/habitats/tank.ts";
import { CONTENT_TEXT } from "../../text/content.ts";

/**
 * Tank sizes, smallest first: a round 5 gal bowl, then standard tanks. Sizes
 * in meters; `size` is in gallons (the unit fish data uses). Prices in coins
 * are what an upgrade to that size costs in the shop.
 */
export const TANK_SIZES: readonly TankSize[] = [
  {
    id: "bowl5",
    kind: "tank",
    name: CONTENT_TEXT.tankSizes.bowl5.name,
    size: 5,
    gallons: 5,
    liters: 19,
    shape: "bowl",
    width: 0.36,
    depth: 0.36,
    height: 0.3,
    price: 0,
  },
  {
    id: "tank15",
    kind: "tank",
    name: CONTENT_TEXT.tankSizes.tank15.name,
    size: 15,
    gallons: 15,
    liters: 57,
    shape: "box",
    width: 0.61,
    depth: 0.31,
    height: 0.32,
    price: 40,
  },
  {
    id: "tank40",
    kind: "tank",
    name: CONTENT_TEXT.tankSizes.tank40.name,
    size: 40,
    gallons: 40,
    liters: 151,
    shape: "box",
    width: 0.91,
    depth: 0.46,
    height: 0.41,
    price: 120,
  },
  {
    id: "tank125",
    kind: "tank",
    name: CONTENT_TEXT.tankSizes.tank125.name,
    size: 125,
    gallons: 125,
    liters: 473,
    shape: "box",
    width: 1.83,
    depth: 0.46,
    height: 0.53,
    price: 300,
  },
];

export function tankSize(id: string): TankSize {
  const size = TANK_SIZES.find((tank) => tank.id === id);
  if (!size) throw new Error(`No tank size ${id}`);
  return size;
}

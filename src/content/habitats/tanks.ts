import type { TankSize } from "../../sim/habitats/tank.ts";

/** Tank sizes, smallest first: a round 5 gal bowl, then standard tanks. Sizes in meters. */
export const TANK_SIZES: readonly TankSize[] = [
  {
    id: "bowl5",
    name: "5 gal bowl",
    gallons: 5,
    liters: 19,
    shape: "bowl",
    width: 0.36,
    depth: 0.36,
    height: 0.3,
  },
  {
    id: "tank15",
    name: "15 gal tank",
    gallons: 15,
    liters: 57,
    shape: "box",
    width: 0.61,
    depth: 0.31,
    height: 0.32,
  },
  {
    id: "tank40",
    name: "40 gal tank",
    gallons: 40,
    liters: 151,
    shape: "box",
    width: 0.91,
    depth: 0.46,
    height: 0.41,
  },
  {
    id: "tank125",
    name: "125 gal tank",
    gallons: 125,
    liters: 473,
    shape: "box",
    width: 1.83,
    depth: 0.46,
    height: 0.53,
  },
];

export function tankSize(id: string): TankSize {
  const size = TANK_SIZES.find((tank) => tank.id === id);
  if (!size) throw new Error(`No tank size ${id}`);
  return size;
}

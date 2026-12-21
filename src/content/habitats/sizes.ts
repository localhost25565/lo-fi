import type { HabitatKind, HabitatSize } from "../../sim/habitats/habitat.ts";
import { TANK_SIZES } from "./tanks.ts";

/**
 * Every habitat size, by kind, smallest first. A new habitat starts at the
 * smallest; the shop sells upgrades to the next one (`price` in coins).
 * Rooms, yards and cages grow in floor area (m²); tanks in gallons.
 * Sizes in meters.
 */
export const HABITAT_SIZES: Readonly<Record<HabitatKind, readonly HabitatSize[]>> = {
  house: [
    {
      id: "room30",
      kind: "house",
      name: "Room",
      size: 30,
      width: 6,
      depth: 5,
      height: 2.6,
      price: 0,
    },
    {
      id: "room45",
      kind: "house",
      name: "Big room",
      size: 45,
      width: 7.5,
      depth: 6,
      height: 2.6,
      price: 300,
    },
    {
      id: "room60",
      kind: "house",
      name: "Open-plan room",
      size: 60,
      width: 8.6,
      depth: 7,
      height: 2.6,
      price: 600,
    },
  ],
  yard: [
    {
      id: "yard90",
      kind: "yard",
      name: "Yard",
      size: 90,
      width: 10,
      depth: 9,
      height: 1.2,
      price: 0,
    },
    {
      id: "yard150",
      kind: "yard",
      name: "Big yard",
      size: 150,
      width: 12.5,
      depth: 12,
      height: 1.2,
      price: 500,
    },
    {
      id: "yard250",
      kind: "yard",
      name: "Paddock",
      size: 250,
      width: 16,
      depth: 15.6,
      height: 1.2,
      price: 900,
    },
  ],
  cage: [
    {
      id: "cage1",
      kind: "cage",
      name: "Cage",
      size: 1.06,
      width: 1.25,
      depth: 0.85,
      height: 1.5,
      price: 0,
    },
    {
      id: "aviary2",
      kind: "cage",
      name: "Small aviary",
      size: 2,
      width: 1.7,
      depth: 1.18,
      height: 1.8,
      price: 150,
    },
    {
      id: "aviary4",
      kind: "cage",
      name: "Aviary",
      size: 4,
      width: 2.5,
      depth: 1.6,
      height: 2,
      price: 350,
    },
  ],
  tank: TANK_SIZES,
};

export function habitatSize(id: string): HabitatSize {
  for (const sizes of Object.values(HABITAT_SIZES)) {
    const size = sizes.find((s) => s.id === id);
    if (size) return size;
  }
  throw new Error(`No habitat size ${id}`);
}

/** The next size up, or undefined at the biggest. */
export function nextSize(size: HabitatSize): HabitatSize | undefined {
  const sizes = HABITAT_SIZES[size.kind];
  return sizes[sizes.findIndex((s) => s.id === size.id) + 1];
}

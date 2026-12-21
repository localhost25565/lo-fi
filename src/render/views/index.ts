import type { Habitat, HabitatKind } from "../../sim/habitats/habitat.ts";
import type { QualitySettings } from "../quality.ts";
import type { HabitatView } from "./habitatView.ts";

type ViewClass = new (habitat: Habitat, quality: QualitySettings) => HabitatView;

/** Each habitat type's view is its own chunk, loaded the first time it's opened. */
const loaders: Record<HabitatKind, () => Promise<ViewClass>> = {
  yard: () => import("./yardView.ts").then((m) => m.YardView),
  house: () => import("./houseView.ts").then((m) => m.HouseView),
  cage: () => import("./cageView.ts").then((m) => m.CageView),
  tank: () => import("./tankView.ts").then((m) => m.TankView),
};

/** Builds the full-detail view of a habitat, with its pets. */
export async function createHabitatView(
  habitat: Habitat,
  quality: QualitySettings,
): Promise<HabitatView> {
  const View = await loaders[habitat.kind]();
  return new View(habitat, quality).init();
}

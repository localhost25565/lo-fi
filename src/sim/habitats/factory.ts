import { preset as findPreset } from "../../content/habitats/presets.ts";
import { habitatSize } from "../../content/habitats/sizes.ts";
import { Cage } from "./cage.ts";
import type { Habitat, HabitatJSON, HabitatKind, HabitatPreset, HabitatSize } from "./habitat.ts";
import { House } from "./house.ts";
import { Tank, type TankGear, type TankSize } from "./tank.ts";
import { Yard } from "./yard.ts";

/** Makes a habitat of a kind from a layout and a size (content/habitats/…). */
export function createHabitat(
  id: string,
  preset: HabitatPreset,
  size: HabitatSize,
  name?: string,
  gear?: TankGear,
): Habitat {
  const kinds: Record<HabitatKind, () => Habitat> = {
    house: () => new House(id, preset, size, name),
    yard: () => new Yard(id, preset, size, name),
    cage: () => new Cage(id, preset, size, name),
    tank: () => new Tank(id, preset, size as TankSize, gear, name),
  };
  return kinds[preset.kind]();
}

/** Remakes a saved habitat (without its pets): layout and size come from content, by id. */
export function habitatFromJSON(json: HabitatJSON): Habitat {
  const habitat = createHabitat(
    json.id,
    findPreset(json.preset),
    habitatSize(json.size),
    json.name,
    { heater: json.heater ?? false, filter: json.filter ?? false },
  );
  if (habitat.kind !== json.kind) throw new Error(`habitat ${json.id} isn't a ${json.kind}`);
  habitat.restore(json);
  return habitat;
}

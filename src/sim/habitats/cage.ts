import type { Animal } from "../entities/animal.ts";
import type { Feature } from "../entities/breed.ts";
import type { Random } from "../random.ts";
import { type Vec3, setVec3 } from "../vec.ts";
import { Habitat, type HabitatKind, clamp } from "./habitat.ts";

/** A cage or aviary with perches. Indoors. Birds fly between perches and the floor. */
export class Cage extends Habitat {
  override get kind(): HabitatKind {
    return "cage";
  }

  override get features(): readonly Feature[] {
    return ["indoors", "perches"];
  }

  override randomSpot(animal: Animal, random: Random, out: Vec3): Vec3 {
    const perches = this.spec.perches ?? [];
    if (animal.breed.moves === "flies" && perches.length > 0 && random.chance(0.65)) {
      const perch = random.pick(perches);
      const along = random.range(-perch.length / 2, perch.length / 2) * 0.8;
      return setVec3(out, perch.x + along, perch.y, perch.z);
    }
    return super.randomSpot(animal, random, out);
  }

  override keepInside(animal: Animal, point: Vec3): Vec3 {
    super.keepInside(animal, point);
    point.y = clamp(point.y, this.floorY, this.spec.height - animal.breed.length * 0.5);
    return point;
  }
}

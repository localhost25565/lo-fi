import type { TraitSettings } from "../entities/breed.ts";
import { Aquatic } from "./aquatic.ts";
import { Company } from "./company.ts";
import { Exercise } from "./exercise.ts";
import type { Trait } from "./trait.ts";

/** Makes the traits a breed's data lists. */
export function makeTraits(settings: TraitSettings): Trait[] {
  const traits: Trait[] = [];
  if (settings.exercise) traits.push(new Exercise(settings.exercise));
  if (settings.company) traits.push(new Company(settings.company));
  if (settings.aquatic) traits.push(new Aquatic(settings.aquatic));
  return traits;
}

import type { TraitSettings } from "../entities/breed.ts";
import { Aquatic } from "./aquatic.ts";
import { Company } from "./company.ts";
import { Exercise } from "./exercise.ts";
import { EyeCare } from "./eyeCare.ts";
import { Grooming } from "./grooming.ts";
import { Cover, Enrichment, Scratching } from "./itemNeed.ts";
import { NightFrights } from "./nightFrights.ts";
import { Outings } from "./outings.ts";
import type { Trait } from "./trait.ts";

/** Makes the traits a breed's data lists. */
export function makeTraits(settings: TraitSettings): Trait[] {
  const traits: Trait[] = [];
  if (settings.exercise) traits.push(new Exercise(settings.exercise));
  if (settings.company) traits.push(new Company(settings.company));
  if (settings.aquatic) traits.push(new Aquatic(settings.aquatic));
  if (settings.grooming) traits.push(new Grooming(settings.grooming));
  if (settings.eyeCare) traits.push(new EyeCare(settings.eyeCare));
  if (settings.enrichment) traits.push(new Enrichment(settings.enrichment));
  if (settings.scratching) traits.push(new Scratching(settings.scratching));
  if (settings.cover) traits.push(new Cover(settings.cover));
  if (settings.outings) traits.push(new Outings(settings.outings));
  if (settings.nightFrights) traits.push(new NightFrights());
  return traits;
}

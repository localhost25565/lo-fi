import { XP } from "../content/progress.ts";
import { Animal } from "./entities/animal.ts";
import type { Habitat } from "./habitats/habitat.ts";
import type { StepContext } from "./step.ts";

/**
 * Whether the home has comfortable room for one more of a breed once every pet
 * in it is grown up, so young never leave their home cramped as they grow.
 */
function roomForOneMore(habitat: Habitat, breed: Animal["breed"]): boolean {
  if (!habitat.canHouse(breed).ok) return false;
  let comfortable = breed.space.comfortable;
  for (const animal of habitat.animals) {
    if (animal.alive) comfortable += animal.breed.space.comfortable;
  }
  return comfortable <= habitat.size + 1e-9;
}

/**
 * Whether a pet could have young now: its species breeds in captivity (its
 * data has `breeding`), it's female, grown up, healthy, rested since its last
 * young, and there's a grown-up healthy male of its breed in the same home,
 * with comfortable room in the home for at least one more once all are grown.
 */
export function canBreed(mother: Animal, habitat: Habitat): boolean {
  const breeding = mother.breed.breeding;
  if (!breeding || mother.sex !== "female" || mother.isBaby) return false;
  if (mother.state !== "healthy" || mother.breedRest > 0) return false;
  const father = habitat.animals.some(
    (a) => a.sex === "male" && a.breed === mother.breed && !a.isBaby && a.state === "healthy",
  );
  if (!father) return false;
  return roomForOneMore(habitat, mother.breed);
}

/**
 * Checks each mother-to-be in a habitat, a few times a second: each has
 * `chancePerDay` of having young per game day while the conditions hold.
 * Babies are born next to their mother, as many as the litter and the room allow.
 */
export function updateBreeding(
  habitat: Habitat,
  dt: number,
  ctx: StepContext,
  newId: () => string,
): void {
  // Copy: babies join the list as they're born.
  const mothers = habitat.animals.filter((animal) => canBreed(animal, habitat));
  for (const mother of mothers) {
    const breeding = mother.breed.breeding;
    if (!breeding) continue;
    if (!ctx.random.chance((breeding.chancePerDay * dt) / ctx.cycle)) continue;
    const litter = ctx.random.int(breeding.litter[0], breeding.litter[1]);
    const babies: string[] = [];
    for (let i = 0; i < litter; i++) {
      if (!roomForOneMore(habitat, mother.breed)) break;
      const baby = new Animal(
        newId(),
        `Baby ${babies.length + 1}`,
        mother.breed,
        Animal.randomPersonality(ctx.random),
        { sex: ctx.random.chance(0.5) ? "female" : "male", age: 0, thinkOffset: ctx.random.next() },
      );
      habitat.add(baby);
      const p = mother.position;
      const spread = mother.breed.length * 0.6;
      baby.placeAt(
        p.x + ctx.random.range(-spread, spread),
        p.y,
        p.z + ctx.random.range(-spread, spread),
      );
      habitat.keepInside(baby, baby.position);
      baby.placeAt(baby.position.x, baby.position.y, baby.position.z);
      baby.heading = mother.heading;
      baby.previousHeading = baby.heading;
      babies.push(baby.id);
    }
    if (babies.length === 0) continue;
    mother.breedRest = breeding.restDays;
    ctx.xp += XP.babyBorn;
    ctx.events.push({ type: "born", habitatId: habitat.id, name: mother.name, babies });
  }
}

/**
 * Tank water chemistry, as data (tuned by playtesting). Levels in ppm, rates
 * per game day. The real nitrogen cycle, kept simple: fish waste and rotting
 * leftovers make ammonia; a filter's bacteria turn ammonia into nitrite and
 * nitrite into nitrate; partial water changes remove all three; live plants
 * take up some nitrate.
 */
export const WATER = {
  /** Ammonia a day from a fish's waste (its breed's mess, at its comfortable stocking). */
  ammoniaPerMess: 1.4,
  /** Ammonia a day from leftovers and waste rotting on the bottom (at dirt 1, in 5 gal). */
  ammoniaPerDirt: 0.8,
  /** Share of ammonia (and of nitrite) a cycled filter converts a day, as a rate. */
  convert: 8,
  /** Nitrate made from each ppm of nitrite (nitrate is measured on a bigger scale). */
  nitratePerNitrite: 30,
  /** Game days a new filter takes to grow its bacteria (to cycle). */
  daysToCycle: 2,
  /** A new filter's bacteria, 0 to 1. */
  newFilter: 0.1,
  /** Levels at which each is as bad as it gets (water quality 0). Harm starts at half. */
  worstAmmonia: 1.6,
  worstNitrite: 1.6,
  worstNitrate: 160,
  /** Share of the water one water change replaces (25%, as fishkeepers do). */
  change: 0.25,
};

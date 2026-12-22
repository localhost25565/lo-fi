/**
 * The shape of a breed's data (content/animals/…). Types only: breeds are plain
 * objects, and every breed runs on the same pet system, so a new breed is mostly
 * one data file.
 */

export type Kind = "dog" | "cat" | "bird" | "fish";

/** How an animal gets around its habitat. */
export type Moves = "walks" | "flies" | "swims";

/** Units habitat sizes are measured in: floor area for rooms, yards and cages; gallons for tanks. */
export type SizeUnit = "m²" | "gal";

/** What a habitat offers. Animals say what they need, not which habitat. */
export type Feature = "water" | "indoors" | "outdoors" | "perches";

export type Personality = "playful" | "shy" | "lazy" | "curious";

export type Sex = "female" | "male";

/** How a breed grows up. Ages in game days. */
export type Growth = {
  /** Age at which a baby is fully grown. */
  adultAge: number;
  /** Size at birth compared with an adult (0 to 1). */
  birthSize: number;
};

/**
 * Breeding, for species that breed in captivity in real life (no entry: it
 * doesn't breed in the game). A pair (a female and a male, both grown up and
 * healthy) in a home with room for the young can have babies.
 */
export type Breeding = {
  /** Smallest and largest litter (or clutch, or brood) kept in the game. */
  litter: readonly [number, number];
  /** Chance each game day that a pair in the right conditions has young. */
  chancePerDay: number;
  /** Game days before the mother can have young again. */
  restDays: number;
};

export type TraitSettings = {
  /**
   * Needs exercise every day (dogs). `perDay`: how many good runs or walks a
   * day it needs; `yard`: how much of that running about in a yard can give
   * (the rest needs walks).
   */
  exercise?: { perDay: number; yard: number };
  /**
   * Its coat needs brushing about every `days` game days, or it mats and gets
   * dirty. `sheds`: how much loose fur an unbrushed coat leaves about a day.
   */
  grooming?: { days: number; sheds?: number };
  /** Eyes that need wiping about every `days` game days (flat-faced breeds: tears spill over). */
  eyeCare?: { days: number };
  /** Gets bored without toys to play with: toys meet its fun need, lasting about `days`. */
  enrichment?: { days: number };
  /** Needs to scratch (cats): a scratching post or cat tree, about every `days`. */
  scratching?: { days: number };
  /** Needs places to hide (fish): plants, caves and wood. */
  cover?: { days: number };
  /** Needs time out of its cage every day (birds), lasting about `days`. */
  outings?: { days: number };
  /** Panics in the dark ("night frights"): sleeps badly without a night light. */
  nightFrights?: boolean;
  /** A flock or social animal: needs another animal of this kind in its habitat. */
  company?: { with: Kind };
  /** Lives in water: needs clean water at the right temperature (°C). */
  aquatic?: { minTemp: number; maxTemp: number };
};

export type Breed = {
  /** Stable id, stored in saves (never the breed's data). */
  id: string;
  /** Display name. */
  name: string;
  /** Scientific or longer name, shown in the info panel. */
  fullName?: string;
  kind: Kind;
  moves: Moves;
  /** Adult body length in meters (nose to tail base; fish: nose to tail tip). */
  length: number;
  /** Speeds in meters per second. */
  speed: { walk: number; run: number };
  food: {
    /** Display name of its food. */
    name: string;
    /** How many meals a game day it needs: more meals means it gets hungry sooner. */
    mealsPerDay: number;
    /** How much harder overfeeding hits it (breeds that gain weight easily). Default: 1. */
    weightGain?: number;
  };
  /** How much mess it makes in a game day, in "dirt" (0 to 1 of a habitat's cleanliness). */
  mess: number;
  /** Habitat size it needs: below `min` it can't live there; below `comfortable` it's cramped. */
  space: { unit: SizeUnit; min: number; comfortable: number };
  /** What its habitat must offer. */
  needsFeatures: readonly Feature[];
  traits: TraitSettings;
  /** Price in the shop, in coins. */
  price: number;
  growth: Growth;
  breeding?: Breeding;
  /** Real-life care notes, shown in the info panel's care guide. */
  care: readonly string[];
};

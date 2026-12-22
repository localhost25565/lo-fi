/**
 * The one color palette: pastel-bright, soft, never neon. Every model takes its
 * colors from here so everything matches (see GAME_PLAN.md, Art style → Color).
 * Values are sRGB hex.
 */
export const palette = {
  // Sky and light
  skyDay: 0xbfe3f2,
  skyHorizon: 0xf6e7d2,
  /** Overhead sky by day: deeper than the horizon, so the sky reads as a gradient. */
  skyTop: 0x8fc4ea,
  /** A faint cool light from the shadow side, so it never goes muddy. */
  fillLight: 0xcfe0f5,
  sunlight: 0xfff1dc,
  groundBounce: 0xc9b99a,

  // Nature
  grass: 0x9ccf86,
  grassDeep: 0x7fb86f,
  leaf: 0x6fae74,
  leafDeep: 0x4f8f62,
  bark: 0x9a7259,
  rock: 0xb8b2ab,
  rockDeep: 0x8f8a86,
  moss: 0x8cc28a,
  /** Bright berries dotted on bushes. */
  berry: 0xe0606e,
  sand: 0xeedcb5,
  water: 0x8fd0e0,

  // Items and decor
  cream: 0xfaf0dc,
  coral: 0xf29e8e,
  peach: 0xf7c59f,
  butter: 0xf6dc8a,
  mint: 0xa8dcc4,
  sky: 0x9cc8ec,
  lilac: 0xc3b1e1,
  rose: 0xeeb0c4,

  // Night
  skyNight: 0x2f3d5c,
  skyNightHorizon: 0x4d5d80,
  skyDusk: 0xe8b8a0,
  moonlight: 0xa9bce0,
  groundNight: 0x3a3a4a,

  // Indoors
  wallpaper: 0xf3e3cf,
  wallpaperDeep: 0xe6cfb4,
  floorWood: 0xc99a6e,
  floorWoodDeep: 0xa97c55,
  fabric: 0x9cb7d8,
  litter: 0xe9e0cc,
  steel: 0xc9ccd2,
  glass: 0xdff2f7,
  waterDeep: 0x5fb4c9,
  waterFoul: 0x9aa36a,
  gravel: 0xcdbfa8,
  mess: 0x8a6a4a,
  kibble: 0xb27a44,
  seed: 0xe6cf8a,
  flake: 0xe0704f,

  // Animal coats, skin and eyes (real colors, softened to the palette)
  goldenCoat: 0xd9a45b,
  goldenLight: 0xf0d29b,
  huskyDark: 0x55595f,
  huskyGrey: 0x7d8288,
  huskyWhite: 0xf4f1ec,
  persianCream: 0xf5ead6,
  persianShade: 0xe3cfae,
  blueCoat: 0x87909d,
  blueCoatLight: 0xa7afba,
  budgieGreen: 0x8fc45c,
  budgieLight: 0xb8dc7a,
  budgieYellow: 0xf3dd72,
  budgieBar: 0x45433f,
  budgieCheek: 0x5d7fc2,
  cockatielGrey: 0x9b9a97,
  cockatielLight: 0xc4c2bc,
  cockatielYellow: 0xf4df86,
  cockatielCheek: 0xef9f58,
  featherWhite: 0xf2efe8,
  bettaPearl: 0xf7efe9,
  bettaRed: 0xd9545b,
  /** A betta's fins fade to this pale pink at the edges. */
  bettaPale: 0xf6c4c8,
  goldfishOrange: 0xf0973e,
  goldfishGold: 0xf7c45e,
  goldfishBelly: 0xfbe4b6,
  /** Every animal's eyes: plain glossy black (the highlight comes from the light). */
  eyeBlack: 0x141112,
  nose: 0x2f2a2a,
  mouth: 0x4a2a2b,
  tongue: 0xec8f95,
  noseRose: 0xd99a98,
  innerEar: 0xf0b8ae,
  irisBrown: 0x5e3f28,
  irisBlue: 0x7fb8e2,
  irisCopper: 0xd98a3a,
  irisDark: 0x2b2522,
  beakHorn: 0xeadbb8,
  beakGrey: 0x8f8c88,
  cereBlue: 0x7d9fd8,
  birdLegs: 0xb9a3a0,

  // The player's character: skin tones, hair and clothes (natural, softened to the palette)
  skinFair: 0xf6dccb,
  skinLight: 0xf1cfb6,
  skinMediumTan: 0xd6a37c,
  skinTan: 0xc08a62,
  skinBrown: 0x9a6646,
  skinDeep: 0x6e4630,
  blush: 0xe99a8c,
  lips: 0xc7786f,
  hairBlack: 0x2e2a2b,
  hairDarkBrown: 0x4a3226,
  hairBrown: 0x7a5236,
  hairAuburn: 0x9b4a2c,
  hairOrange: 0xd8743a,
  hairBlonde: 0xe7c77d,
  hairGrey: 0xc9c6c2,
  clothTeal: 0x3fa7a4,
  clothJeans: 0x5576a8,
  clothGreen: 0x6bb05a,
  clothBrown: 0x8a6142,
  clothNavy: 0x3f4f75,
  clothCharcoal: 0x56535a,
  clothWhite: 0xf3f0ea,
  clothRed: 0xd8625e,
  clothYellow: 0xf1cf63,
  clothPink: 0xeea6b9,
  clothLilac: 0xb7a2dd,
  clothSky: 0x8fc0e8,
  clothKhaki: 0xc9b48a,

  // Neutrals
  ink: 0x3c3a40,

  // Surfaces the player can choose (wallpapers, floors, ground, cage lining)
  sage: 0xd6e3c8,
  sageDeep: 0xbccfaa,
  skyWall: 0xd3e6f2,
  skyWallDeep: 0xb5d1e6,
  roseWall: 0xf4dad9,
  roseWallDeep: 0xe6bfc0,
  pine: 0xe3c08f,
  pineDeep: 0xcfa572,
  tile: 0xeef0ee,
  tileDeep: 0xcfd6d6,
  clover: 0x86c07a,
  cloverLight: 0xb6dc98,
  paper: 0xf7f4ec,
  kraft: 0xd8b48a,
  kraftDeep: 0xbf9668,
  white: 0xffffff,
} as const;

export type PaletteColor = keyof typeof palette;

/** A surface's two colors (content names palette colors by name), as hex. */
export function surfaceColors(colors: { deep: string; light: string }): {
  bottom: number;
  top: number;
} {
  const get = (name: string): number => palette[name as PaletteColor] ?? palette.cream;
  return { bottom: get(colors.deep), top: get(colors.light) };
}

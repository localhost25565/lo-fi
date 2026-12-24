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
  goldenCoat: 0xf4b272,
  goldenLight: 0xfff4ec,
  goldenBrow: 0xffd0a0,
  goldenCream: 0xfbe2be,
  goldenPale: 0xf8ca90,
  goldenDeep: 0xd98c4b,
  huskyDark: 0x565b66,
  huskySilver: 0x9ba2ae,
  huskyRed: 0xb87048,
  huskySable: 0x8d6a52,
  furWhite: 0xf8f5f1,
  furBlack: 0x37343b,
  furCream: 0xf7e2c2,
  huskyWhite: 0xf8f5f1,
  persianCream: 0xfbeed9,
  blueCoat: 0x8c93a3,
  catCream: 0xf4d3a6,
  catRed: 0xe89a54,
  catChocolate: 0x7c5445,
  catLilac: 0xc4b2b3,
  catSilver: 0xd8d9de,
  catGolden: 0xe0b276,
  /** The pale body of a colorpoint cat, and the darkest of its points. */
  catIvory: 0xf7ebda,
  sealPoint: 0x5f473d,
  budgieGreen: 0x8fc45c,
  budgieLight: 0xb8dc7a,
  budgieYellow: 0xf3dd72,
  budgieBar: 0x45433f,
  budgieCheek: 0x5d7fc2,
  budgieSky: 0x74b4e6,
  budgieSkyLight: 0xa3d2f2,
  budgieCobalt: 0x4a7fd0,
  budgieViolet: 0x8a74cb,
  budgieVioletLight: 0xb2a1e2,
  budgieGrey: 0x9fa6ad,
  budgieGreyLight: 0xc6ccd1,
  budgieBarGrey: 0x8d8b88,
  cockatielGrey: 0x9b9a97,
  cockatielLight: 0xc4c2bc,
  cockatielYellow: 0xf4df86,
  cockatielCheek: 0xef9f58,
  cockatielCinnamon: 0xb89c85,
  cockatielFawn: 0xd9c5b2,
  cockatielPale: 0xfbf1cb,
  cockatielPeach: 0xf7cba2,
  featherWhite: 0xf2efe8,
  bettaPearl: 0xf7efe9,
  bettaRed: 0xd9545b,
  /** A betta's fins fade to this pale pink at the edges. */
  bettaPale: 0xf6c4c8,
  bettaBlue: 0x3f6ccb,
  bettaTurquoise: 0x38aeb4,
  bettaBlack: 0x3c3947,
  bettaYellow: 0xf4cf58,
  bettaLavender: 0xa78cd6,
  bettaSky: 0xa9d0f2,
  goldfishRed: 0xe8603a,
  goldfishWhite: 0xfbf5ec,
  goldfishYellow: 0xf9d662,
  goldfishBronze: 0xa38a52,
  goldfishOrange: 0xf0973e,
  goldfishGold: 0xf7c45e,
  goldfishBelly: 0xffefcf,
  /** Every animal's eyes: plain glossy black (the highlight comes from the light). */
  eyeBlack: 0x141112,
  nose: 0x4a4043,
  mouth: 0x4a2a2b,
  /** A cat's fine mouth line. */
  whiskerLine: 0x9c7278,
  whisker: 0xd9d5d6,
  tongue: 0xf0606a,
  noseRose: 0xf0a0a0,
  innerEar: 0xfbb9b4,
  irisBrown: 0x8a5030,
  irisBlue: 0x5aaef0,
  irisCopper: 0xf2a233,
  irisDark: 0x5b3626,
  irisGold: 0xf4d04a,
  irisGreen: 0x86c267,
  /** Collar buckles, name tags and bells. */
  brass: 0xf3b83f,
  beakHorn: 0xeadbb8,
  beakGrey: 0x8f8c88,
  cereBlue: 0x7d9fd8,
  birdLegs: 0xb9a3a0,

  // The player's character: skin tones, hair and clothes (warm and bright, like painted clay)
  skinFair: 0xfcd6bd,
  skinLight: 0xf9c4a2,
  skinMediumTan: 0xdfa078,
  skinTan: 0xcb8a60,
  skinBrown: 0xa96643,
  skinDeep: 0x7c472f,
  blush: 0xf0846f,
  lips: 0xc7786f,
  hairBlack: 0x352b2c,
  hairDarkBrown: 0x5a392c,
  hairBrown: 0x8b5138,
  hairAuburn: 0xb9482c,
  hairOrange: 0xea6f36,
  hairBlonde: 0xf3c077,
  hairGrey: 0xd2cdcb,
  clothTeal: 0x2c9a92,
  clothJeans: 0x3a7199,
  clothGreen: 0x4f9a5f,
  clothBrown: 0xa5653f,
  clothNavy: 0x2f4d6e,
  clothCharcoal: 0x4a4a52,
  clothWhite: 0xf7f3ec,
  clothRed: 0xf25a42,
  clothYellow: 0xf7c152,
  clothPink: 0xf5879f,
  clothLilac: 0xa98ddb,
  clothSky: 0x3f93cf,
  clothKhaki: 0xe3b480,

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

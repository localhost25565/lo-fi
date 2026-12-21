/**
 * The one color palette: pastel-bright, soft, never neon. Every model takes its
 * colors from here so everything matches (see GAME_PLAN.md, Art style → Color).
 * Values are sRGB hex.
 */
export const palette = {
  // Sky and light
  skyDay: 0xbfe3f2,
  skyHorizon: 0xf6e7d2,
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

  // Neutrals
  ink: 0x3c3a40,
  white: 0xffffff,
} as const;

export type PaletteColor = keyof typeof palette;

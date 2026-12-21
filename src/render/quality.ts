/**
 * Graphics settings. Low must hold 60 fps on the oldest supported phones
 * (iPhone 11, Pixel 4); medium and high trade speed for looks.
 */
export type QualityLevel = "low" | "medium" | "high";

export type QualitySettings = {
  /** Highest device pixel ratio used: 1 on low, up to 2 on high. */
  maxPixelRatio: number;
  antialias: boolean;
  /** Size of the one shadow map, in pixels. */
  shadowMapSize: number;
  /** Shadow edge blur in shadow-map texels (PCF): softer on higher settings. */
  shadowRadius: number;
  /** Post-processing passes. Never on low. None exist yet. */
  postProcessing: boolean;
  /** Facet detail for the modeling kit: 0 is the fewest facets. */
  detail: 0 | 1 | 2;
};

export const QUALITY_LEVELS: readonly QualityLevel[] = ["low", "medium", "high"];

export const QUALITY: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: {
    maxPixelRatio: 1,
    antialias: false,
    shadowMapSize: 512,
    shadowRadius: 1,
    postProcessing: false,
    detail: 0,
  },
  medium: {
    maxPixelRatio: 1.5,
    antialias: true,
    shadowMapSize: 1024,
    shadowRadius: 3,
    postProcessing: false,
    detail: 1,
  },
  high: {
    maxPixelRatio: 2,
    antialias: true,
    shadowMapSize: 2048,
    shadowRadius: 4,
    postProcessing: true,
    detail: 2,
  },
};

export function isQualityLevel(value: unknown): value is QualityLevel {
  return QUALITY_LEVELS.includes(value as QualityLevel);
}

/**
 * The starting level. A `?quality=low|medium|high` URL parameter wins (for
 * testing), then the player's saved setting; otherwise touch-first devices (phones, tablets) start on low and
 * everything else on medium. The automatic speed check comes later.
 */
export function pickQuality(
  search: string,
  coarsePointer: boolean,
  saved: QualityLevel | null = null,
): QualityLevel {
  const asked = new URLSearchParams(search).get("quality");
  if (isQualityLevel(asked)) return asked;
  if (saved) return saved;
  return coarsePointer ? "low" : "medium";
}

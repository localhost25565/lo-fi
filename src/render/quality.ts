/**
 * Graphics settings: two levels, plus Auto (no saved level: the device check
 * picks). Low must hold 60 fps on 2026 baseline phones; high trades speed for
 * looks on fast devices.
 */
export type QualityLevel = "low" | "high";

export type QualitySettings = {
  /** Highest device pixel ratio used: 1.5 on low, 2 on high. */
  maxPixelRatio: number;
  antialias: boolean;
  /** Size of the one shadow map, in pixels. */
  shadowMapSize: number;
  /** Shadow edge blur in shadow-map texels (PCF): softer on higher settings. */
  shadowRadius: number;
  /** Post-processing passes. Never on low. None exist yet. */
  postProcessing: boolean;
  /** Facet detail for the modeling kit: 0 is the fewest facets (no level uses it now). */
  detail: 0 | 1 | 2;
};

export const QUALITY_LEVELS: readonly QualityLevel[] = ["low", "high"];

export const QUALITY: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: {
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
 * The level the device check suggests, from how long the check's fixed work
 * took (milliseconds; see render/benchmark.ts). Phones and tablets (a coarse
 * pointer) stay on low: their screens have more pixels per CPU, and they run
 * warm and on battery.
 */
export function levelForSpeed(ms: number, coarsePointer: boolean): QualityLevel {
  if (coarsePointer) return "low";
  return ms <= 7 ? "high" : "low";
}

/** One step down from a level (low stays low). */
export function stepDown(_level: QualityLevel): QualityLevel {
  return "low";
}

/**
 * A stored level, from before there were two: "medium" had low's settings
 * now, so it becomes low. Anything else not a level is null.
 */
export function storedLevel(value: unknown): QualityLevel | null {
  if (value === "medium") return "low";
  return isQualityLevel(value) ? value : null;
}

/**
 * The starting level. A `?quality=low|high` URL parameter wins (for
 * testing), then the player's own setting, then what the device check found
 * (`measured`); with none of those, low.
 */
export function pickQuality(
  search: string,
  _coarsePointer: boolean,
  saved: QualityLevel | null = null,
  measured: QualityLevel | null = null,
): QualityLevel {
  const asked = new URLSearchParams(search).get("quality");
  if (isQualityLevel(asked)) return asked;
  if (saved) return saved;
  if (measured) return measured;
  return "low";
}

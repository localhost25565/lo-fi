/**
 * The home map: a honeycomb of hex cells, like the app grid on Apple Watch.
 * Cells use axial coordinates (q, r); pointy-topped hexes. The map grows
 * outward from the center: a new habitat goes in a free cell next to one the
 * player already has.
 */
export type Cell = { q: number; r: number };

/** The six neighbors of a cell, in order around it. */
const DIRECTIONS: readonly Cell[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function sameCell(a: Cell, b: Cell): boolean {
  return a.q === b.q && a.r === b.r;
}

export function neighbors(cell: Cell): Cell[] {
  return DIRECTIONS.map((d) => ({ q: cell.q + d.q, r: cell.r + d.r }));
}

/** Steps from the center (0 for the center cell). */
export function ring(cell: Cell): number {
  return (Math.abs(cell.q) + Math.abs(cell.r) + Math.abs(cell.q + cell.r)) / 2;
}

/** Center of a cell on the map, for cells `size` across from flat side to flat side. */
export function cellCenter(cell: Cell, size: number): { x: number; z: number } {
  const radius = size / Math.sqrt(3);
  return { x: size * (cell.q + cell.r / 2), z: radius * 1.5 * cell.r };
}

/**
 * Free cells a new habitat could go in: next to a used one (or the center, if
 * there are none), nearest the center first, then in a fixed order.
 */
export function freeCells(used: readonly Cell[]): Cell[] {
  if (used.length === 0) return [{ q: 0, r: 0 }];
  const seen = new Set(used.map((c) => `${c.q},${c.r}`));
  const free: Cell[] = [];
  for (const cell of used) {
    for (const next of neighbors(cell)) {
      const key = `${next.q},${next.r}`;
      if (seen.has(key)) continue;
      seen.add(key);
      free.push(next);
    }
  }
  return free.sort((a, b) => ring(a) - ring(b) || a.r - b.r || a.q - b.q);
}

/** Whether a new habitat may go in this cell. */
export function canPlace(used: readonly Cell[], cell: Cell): boolean {
  return freeCells(used).some((free) => sameCell(free, cell));
}

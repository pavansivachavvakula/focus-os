import type { OverviewLayout, OverviewTileId, TileRect } from '../types';

export const OVERVIEW_TILE_IDS: readonly OverviewTileId[] = ['tasks', 'exams', 'goals'];

export const GRID_COLS = 12;
export const DEFAULT_GRID_ROWS = 12;
export const MIN_TILE_W = 3;
export const MIN_TILE_H = 3;
export const MAX_TILE_H = 20;

export const DEFAULT_RAIL_WIDTH = 360;
export const MIN_RAIL_WIDTH = 280;
export const MAX_RAIL_WIDTH = 560;

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export type OverviewLayoutPresetId = 'default' | 'columns' | 'sidebar';

export const DEFAULT_OVERVIEW_LAYOUT: OverviewLayout = {
  tiles: {
    tasks: { x: 0, y: 0, w: 12, h: 6 },
    exams: { x: 0, y: 6, w: 6, h: 6 },
    goals: { x: 6, y: 6, w: 6, h: 6 },
  },
  railWidth: DEFAULT_RAIL_WIDTH,
};

export const OVERVIEW_LAYOUT_PRESETS: ReadonlyArray<{
  id: OverviewLayoutPresetId;
  label: string;
  tiles: Record<OverviewTileId, TileRect>;
}> = [
  {
    id: 'default',
    label: 'Default',
    tiles: {
      tasks: { x: 0, y: 0, w: 12, h: 6 },
      exams: { x: 0, y: 6, w: 6, h: 6 },
      goals: { x: 6, y: 6, w: 6, h: 6 },
    },
  },
  {
    id: 'columns',
    label: 'Columns',
    tiles: {
      tasks: { x: 0, y: 0, w: 4, h: 12 },
      exams: { x: 4, y: 0, w: 4, h: 12 },
      goals: { x: 8, y: 0, w: 4, h: 12 },
    },
  },
  {
    id: 'sidebar',
    label: 'Focus Tasks',
    tiles: {
      tasks: { x: 0, y: 0, w: 7, h: 12 },
      exams: { x: 7, y: 0, w: 5, h: 6 },
      goals: { x: 7, y: 6, w: 5, h: 6 },
    },
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneRect(rect: TileRect): TileRect {
  return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

export function cloneTiles(
  tiles: Record<OverviewTileId, TileRect>,
): Record<OverviewTileId, TileRect> {
  return {
    tasks: cloneRect(tiles.tasks),
    exams: cloneRect(tiles.exams),
    goals: cloneRect(tiles.goals),
  };
}

export function cloneOverviewLayout(layout: OverviewLayout): OverviewLayout {
  return {
    tiles: cloneTiles(layout.tiles),
    railWidth: layout.railWidth,
  };
}

export function cloneDefaultOverviewLayout(): OverviewLayout {
  return cloneOverviewLayout(DEFAULT_OVERVIEW_LAYOUT);
}

export function rectsOverlap(a: TileRect, b: TileRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function tileRectsEqual(a: TileRect, b: TileRect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

export function tilesEqual(
  a: Record<OverviewTileId, TileRect>,
  b: Record<OverviewTileId, TileRect>,
): boolean {
  return OVERVIEW_TILE_IDS.every((id) => tileRectsEqual(a[id], b[id]));
}

export function clampTileRect(rect: TileRect): TileRect {
  const w = Math.min(GRID_COLS, Math.max(MIN_TILE_W, Math.round(rect.w)));
  const h = Math.min(MAX_TILE_H, Math.max(MIN_TILE_H, Math.round(rect.h)));
  const x = Math.min(GRID_COLS - w, Math.max(0, Math.round(rect.x)));
  const y = Math.max(0, Math.round(rect.y));
  return { x, y, w, h };
}

export function clampRailWidth(width: unknown): number {
  if (typeof width !== 'number' || !Number.isFinite(width)) return DEFAULT_RAIL_WIDTH;
  return Math.min(MAX_RAIL_WIDTH, Math.max(MIN_RAIL_WIDTH, Math.round(width)));
}

export function resolveAllCollisions(
  tiles: Record<OverviewTileId, TileRect>,
  pinnedId?: OverviewTileId,
): Record<OverviewTileId, TileRect> {
  const next = cloneTiles(tiles);
  for (let pass = 0; pass < 64; pass++) {
    const order = [...OVERVIEW_TILE_IDS].sort((a, b) => {
      if (a === pinnedId) return -1;
      if (b === pinnedId) return 1;
      const ra = next[a];
      const rb = next[b];
      if (ra.y !== rb.y) return ra.y - rb.y;
      if (ra.x !== rb.x) return ra.x - rb.x;
      return a.localeCompare(b);
    });

    let moved = false;
    for (let i = 0; i < order.length; i++) {
      const idA = order[i]!;
      const rectA = next[idA];
      for (let j = i + 1; j < order.length; j++) {
        const idB = order[j]!;
        const rectB = next[idB];
        if (!rectsOverlap(rectA, rectB)) continue;
        next[idB] = { ...rectB, y: rectA.y + rectA.h };
        moved = true;
      }
    }
    if (!moved) break;
  }
  return next;
}

export function resolveTileResize(
  startTiles: Record<OverviewTileId, TileRect>,
  activeId: OverviewTileId,
  candidateRect: TileRect,
  edge: ResizeEdge,
): Record<OverviewTileId, TileRect> {
  const next = cloneTiles(startTiles);
  const active = clampTileRect(candidateRect);
  next[activeId] = active;

  const activeRight = active.x + active.w;
  const activeBottom = active.y + active.h;

  for (const otherId of OVERVIEW_TILE_IDS) {
    if (otherId === activeId) continue;
    const other = next[otherId];
    if (!rectsOverlap(active, other)) continue;

    const otherRight = other.x + other.w;
    const otherBottom = other.y + other.h;

    if (edge.includes('e') && other.x < activeRight && otherRight - activeRight >= MIN_TILE_W) {
      next[otherId] = { ...other, x: activeRight, w: otherRight - activeRight };
    } else if (edge.includes('w') && active.x < otherRight && active.x - other.x >= MIN_TILE_W) {
      next[otherId] = { ...other, w: active.x - other.x };
    } else if (
      edge.includes('s') &&
      other.y < activeBottom &&
      otherBottom - activeBottom >= MIN_TILE_H
    ) {
      next[otherId] = { ...other, y: activeBottom, h: otherBottom - activeBottom };
    } else if (edge.includes('n') && active.y < otherBottom && active.y - other.y >= MIN_TILE_H) {
      next[otherId] = { ...other, h: active.y - other.y };
    }
  }

  return resolveAllCollisions(next, activeId);
}

function hasAnyOverlap(tiles: Record<OverviewTileId, TileRect>): boolean {
  for (let i = 0; i < OVERVIEW_TILE_IDS.length; i++) {
    const a = tiles[OVERVIEW_TILE_IDS[i]!];
    for (let j = i + 1; j < OVERVIEW_TILE_IDS.length; j++) {
      const b = tiles[OVERVIEW_TILE_IDS[j]!];
      if (rectsOverlap(a, b)) return true;
    }
  }
  return false;
}

function isWithinGridBounds(rect: TileRect): boolean {
  return rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= GRID_COLS;
}

export function resolveTileMove(
  startTiles: Record<OverviewTileId, TileRect>,
  activeId: OverviewTileId,
  targetX: number,
  targetY: number,
): Record<OverviewTileId, TileRect> {
  const next = cloneTiles(startTiles);
  const activeStart = startTiles[activeId];
  const moved = clampTileRect({ ...activeStart, x: targetX, y: targetY });
  if (tileRectsEqual(moved, activeStart)) return next;

  next[activeId] = moved;

  const overlappingIds = OVERVIEW_TILE_IDS.filter(
    (id) => id !== activeId && rectsOverlap(moved, startTiles[id]),
  );

  if (overlappingIds.length > 0) {
    // Try placing a single overlapped tile directly into the active tile's old slot.
    if (overlappingIds.length === 1) {
      const otherId = overlappingIds[0]!;
      const directCandidate = cloneTiles(next);
      const placed: TileRect = {
        ...startTiles[otherId],
        x: activeStart.x,
        y: activeStart.y,
      };
      if (isWithinGridBounds(placed)) {
        directCandidate[otherId] = placed;
        if (!hasAnyOverlap(directCandidate)) return directCandidate;
      }
    }

    // Try shifting all overlapped tiles by the inverse delta (handles row swaps cleanly).
    const dx = activeStart.x - moved.x;
    const dy = activeStart.y - moved.y;
    const shiftCandidate = cloneTiles(next);
    let inBounds = true;
    for (const otherId of overlappingIds) {
      const other = startTiles[otherId];
      const shifted: TileRect = { ...other, x: other.x + dx, y: other.y + dy };
      if (!isWithinGridBounds(shifted)) {
        inBounds = false;
        break;
      }
      shiftCandidate[otherId] = shifted;
    }
    if (inBounds && !hasAnyOverlap(shiftCandidate)) return shiftCandidate;
  }

  return resolveAllCollisions(next, activeId);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function sanitizeOverviewLayout(raw: unknown): OverviewLayout {
  const fallback = cloneDefaultOverviewLayout();
  if (!isRecord(raw)) return fallback;

  const railWidth = clampRailWidth(raw.railWidth);
  const rawTiles = isRecord(raw.tiles) ? raw.tiles : {};
  const tiles = cloneTiles(fallback.tiles);

  for (const id of OVERVIEW_TILE_IDS) {
    const candidate = rawTiles[id];
    if (!isRecord(candidate)) continue;
    if (
      !isFiniteNumber(candidate.x) ||
      !isFiniteNumber(candidate.y) ||
      !isFiniteNumber(candidate.w) ||
      !isFiniteNumber(candidate.h)
    ) {
      continue;
    }
    tiles[id] = clampTileRect({
      x: candidate.x,
      y: candidate.y,
      w: candidate.w,
      h: candidate.h,
    });
  }

  return {
    tiles: resolveAllCollisions(tiles),
    railWidth,
  };
}

export function isDefaultOverviewLayout(layout: OverviewLayout): boolean {
  return (
    layout.railWidth === DEFAULT_OVERVIEW_LAYOUT.railWidth &&
    tilesEqual(layout.tiles, DEFAULT_OVERVIEW_LAYOUT.tiles)
  );
}

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { GripHorizontal } from 'lucide-react';
import { Flip, prefersReducedMotion } from '../lib/gsapSetup';
import {
  DEFAULT_GRID_ROWS,
  DEFAULT_RAIL_WIDTH,
  GRID_COLS,
  MAX_RAIL_WIDTH,
  MAX_TILE_H,
  MIN_RAIL_WIDTH,
  MIN_TILE_H,
  MIN_TILE_W,
  OVERVIEW_TILE_IDS,
  clampRailWidth,
  clampTileRect,
  resolveTileMove,
  resolveTileResize,
  tilesEqual,
  type ResizeEdge,
} from '../lib/layout';
import type { OverviewLayout, OverviewTileId, TileRect } from '../types';

const TILE_LABELS: Record<OverviewTileId, string> = {
  tasks: 'Tasks',
  exams: 'Exams',
  goals: 'Goals',
};

const EDGE_HANDLES: ReadonlyArray<{ edge: ResizeEdge; className: string; label: string }> = [
  { edge: 'n', className: 'tile-resize-edge tile-resize-n', label: 'top' },
  { edge: 's', className: 'tile-resize-edge tile-resize-s', label: 'bottom' },
  { edge: 'e', className: 'tile-resize-edge tile-resize-e', label: 'right' },
  { edge: 'w', className: 'tile-resize-edge tile-resize-w', label: 'left' },
];

const CORNER_HANDLES: ReadonlyArray<{ edge: ResizeEdge; className: string; label: string }> = [
  { edge: 'nw', className: 'tile-resize-corner tile-resize-nw', label: 'top-left' },
  { edge: 'ne', className: 'tile-resize-corner tile-resize-ne', label: 'top-right' },
  { edge: 'sw', className: 'tile-resize-corner tile-resize-sw', label: 'bottom-left' },
];

const MOBILE_ROW_PX = 48;
const MIN_MAIN_WIDTH_WITH_RAIL = 420;

type ActiveInteraction =
  | {
      kind: 'resize';
      tileId: OverviewTileId;
      edge: ResizeEdge;
      startX: number;
      startY: number;
      startTiles: Record<OverviewTileId, TileRect>;
      colUnit: number;
      rowUnit: number;
    }
  | {
      kind: 'move';
      tileId: OverviewTileId;
      startX: number;
      startY: number;
      startTiles: Record<OverviewTileId, TileRect>;
      colUnit: number;
      rowUnit: number;
    }
  | {
      kind: 'mobile-resize';
      tileId: OverviewTileId;
      startY: number;
      startTiles: Record<OverviewTileId, TileRect>;
    }
  | {
      kind: 'rail';
      startX: number;
      startWidth: number;
    };

interface ActiveBadge {
  kind: ActiveInteraction['kind'];
  tileId?: OverviewTileId;
  edge?: ResizeEdge;
}

function readMediaMatches(query: string, fallback: boolean): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return fallback;
  return window.matchMedia(query).matches;
}

export function OverviewGrid(props: {
  layout: OverviewLayout;
  customizeMode: boolean;
  onCommitTiles: (tiles: Record<OverviewTileId, TileRect>) => void;
  onCommitRailWidth: (railWidth: number) => void;
  tasksNode: JSX.Element;
  examsNode: JSX.Element;
  goalsNode: JSX.Element;
  pomodoroNode: JSX.Element;
}): JSX.Element {
  const {
    layout,
    customizeMode,
    onCommitTiles,
    onCommitRailWidth,
    tasksNode,
    examsNode,
    goalsNode,
    pomodoroNode,
  } = props;

  const [isGridViewport, setIsGridViewport] = useState(() =>
    readMediaMatches('(min-width: 768px)', true),
  );
  const [isLgViewport, setIsLgViewport] = useState(() =>
    readMediaMatches('(min-width: 1024px)', true),
  );
  const [rowPx, setRowPx] = useState(0);
  const [previewTiles, setPreviewTiles] = useState<Record<OverviewTileId, TileRect> | null>(null);
  const [liveRailWidth, setLiveRailWidth] = useState(layout.railWidth);
  const [activeBadge, setActiveBadge] = useState<ActiveBadge | null>(null);

  const mainRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<Record<OverviewTileId, HTMLDivElement | null>>({
    tasks: null,
    exams: null,
    goals: null,
  });
  const interactionRef = useRef<ActiveInteraction | null>(null);
  const previewTilesRef = useRef<Record<OverviewTileId, TileRect> | null>(null);
  const liveRailWidthRef = useRef<number>(layout.railWidth);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  const onCommitTilesRef = useRef(onCommitTiles);
  const onCommitRailWidthRef = useRef(onCommitRailWidth);
  onCommitTilesRef.current = onCommitTiles;
  onCommitRailWidthRef.current = onCommitRailWidth;

  const tileNodes: Record<OverviewTileId, JSX.Element> = {
    tasks: tasksNode,
    exams: examsNode,
    goals: goalsNode,
  };

  useEffect(() => {
    if (interactionRef.current?.kind !== 'rail') {
      setLiveRailWidth(layout.railWidth);
      liveRailWidthRef.current = layout.railWidth;
    }
  }, [layout.railWidth]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqMd = window.matchMedia('(min-width: 768px)');
    const mqLg = window.matchMedia('(min-width: 1024px)');
    const sync = (): void => {
      setIsGridViewport(mqMd.matches);
      setIsLgViewport(mqLg.matches);
    };
    sync();
    mqMd.addEventListener('change', sync);
    mqLg.addEventListener('change', sync);
    return () => {
      mqMd.removeEventListener('change', sync);
      mqLg.removeEventListener('change', sync);
    };
  }, []);

  const gapPx = isLgViewport ? 16 : 12;

  useLayoutEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl || !isGridViewport) {
      setRowPx(0);
      return;
    }
    const measure = (): void => {
      const cs = window.getComputedStyle(mainEl);
      const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const innerH = mainEl.clientHeight - padY;
      if (innerH <= 0) return;
      const computed = Math.max(
        36,
        Math.floor((innerH - gapPx * (DEFAULT_GRID_ROWS - 1)) / DEFAULT_GRID_ROWS),
      );
      setRowPx((prev) => (prev === computed ? prev : computed));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(mainEl);
    return () => ro.disconnect();
  }, [isGridViewport, gapPx]);

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    if (!state) return;
    flipStateRef.current = null;
    if (prefersReducedMotion()) return;
    Flip.from(state, {
      duration: 0.22,
      ease: 'power3.out',
      overwrite: 'auto',
      clearProps: 'transform',
    });
  }, [previewTiles]);

  const endInteraction = useCallback(
    (commit: boolean): void => {
      const current = interactionRef.current;
      interactionRef.current = null;
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
      delete document.body.dataset.resizing;
      document.body.style.cursor = '';

      if (current) {
        if (current.kind === 'rail') {
          if (commit && liveRailWidthRef.current !== current.startWidth) {
            onCommitRailWidthRef.current(liveRailWidthRef.current);
          } else if (!commit) {
            liveRailWidthRef.current = current.startWidth;
            setLiveRailWidth(current.startWidth);
          }
        } else {
          const latest = previewTilesRef.current;
          if (commit && latest && !tilesEqual(latest, current.startTiles)) {
            onCommitTilesRef.current(latest);
          }
        }
      }

      previewTilesRef.current = null;
      setPreviewTiles(null);
      setActiveBadge(null);
    },
    [],
  );

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
      delete document.body.dataset.resizing;
      document.body.style.cursor = '';
    };
  }, []);

  const updatePreviewTiles = useCallback(
    (activeId: OverviewTileId, nextTiles: Record<OverviewTileId, TileRect>): void => {
      const current = interactionRef.current;
      const prev =
        previewTilesRef.current ??
        (current && current.kind !== 'rail' ? current.startTiles : undefined);
      if (prev && tilesEqual(prev, nextTiles)) return;

      if (isGridViewport && !prefersReducedMotion()) {
        const siblings: HTMLElement[] = [];
        for (const id of OVERVIEW_TILE_IDS) {
          if (id === activeId) continue;
          const el = tileRefs.current[id];
          if (el) siblings.push(el);
        }
        if (siblings.length > 0) {
          flipStateRef.current = Flip.getState(siblings);
        }
      }

      previewTilesRef.current = nextTiles;
      setPreviewTiles(nextTiles);
    },
    [isGridViewport],
  );

  const attachDragListeners = useCallback(
    (cursor: string): void => {
      cleanupDragRef.current?.();
      document.body.dataset.resizing = 'true';
      document.body.style.cursor = cursor;

      const onMove = (e: PointerEvent): void => {
        const current = interactionRef.current;
        if (!current) return;

        if (current.kind === 'rail') {
          const maxAllowed = Math.min(
            MAX_RAIL_WIDTH,
            Math.max(MIN_RAIL_WIDTH, window.innerWidth - MIN_MAIN_WIDTH_WITH_RAIL),
          );
          const rawWidth = current.startWidth - (e.clientX - current.startX);
          const clamped = Math.min(maxAllowed, Math.max(MIN_RAIL_WIDTH, clampRailWidth(rawWidth)));
          if (clamped !== liveRailWidthRef.current) {
            liveRailWidthRef.current = clamped;
            setLiveRailWidth(clamped);
          }
          return;
        }

        if (current.kind === 'mobile-resize') {
          const startRect = current.startTiles[current.tileId];
          const dRows = Math.round((e.clientY - current.startY) / MOBILE_ROW_PX);
          const nextH = Math.min(MAX_TILE_H, Math.max(MIN_TILE_H, startRect.h + dRows));
          const candidate: TileRect = { ...startRect, h: nextH };
          const nextTiles = resolveTileResize(current.startTiles, current.tileId, candidate, 's');
          updatePreviewTiles(current.tileId, nextTiles);
          return;
        }

        const dCols = Math.round((e.clientX - current.startX) / current.colUnit);
        const dRows = Math.round((e.clientY - current.startY) / current.rowUnit);

        if (current.kind === 'move') {
          const startRect = current.startTiles[current.tileId];
          const nextTiles = resolveTileMove(
            current.startTiles,
            current.tileId,
            startRect.x + dCols,
            startRect.y + dRows,
          );
          updatePreviewTiles(current.tileId, nextTiles);
          return;
        }

        // Grid resize
        const startRect = current.startTiles[current.tileId];
        let x = startRect.x;
        let y = startRect.y;
        let w = startRect.w;
        let h = startRect.h;

        if (current.edge.includes('e')) {
          w = startRect.w + dCols;
        }
        if (current.edge.includes('w')) {
          const maxShiftRight = startRect.w - MIN_TILE_W;
          const maxShiftLeft = -startRect.x;
          const clampedDx = Math.min(maxShiftRight, Math.max(maxShiftLeft, dCols));
          x = startRect.x + clampedDx;
          w = startRect.w - clampedDx;
        }
        if (current.edge.includes('s')) {
          h = startRect.h + dRows;
        }
        if (current.edge.includes('n')) {
          const maxShiftDown = startRect.h - MIN_TILE_H;
          const maxShiftUp = -startRect.y;
          const clampedDy = Math.min(maxShiftDown, Math.max(maxShiftUp, dRows));
          y = startRect.y + clampedDy;
          h = startRect.h - clampedDy;
        }

        const nextTiles = resolveTileResize(
          current.startTiles,
          current.tileId,
          { x, y, w, h },
          current.edge,
        );
        updatePreviewTiles(current.tileId, nextTiles);
      };

      const onUp = (): void => endInteraction(true);
      const onCancel = (): void => endInteraction(false);
      const onKeyDown = (e: globalThis.KeyboardEvent): void => {
        if (e.key === 'Escape') {
          e.preventDefault();
          endInteraction(false);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKeyDown);

      cleanupDragRef.current = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('keydown', onKeyDown);
      };
    },
    [endInteraction, updatePreviewTiles],
  );

  const measureGridUnits = (): { colUnit: number; rowUnit: number } => {
    const gridEl = gridRef.current;
    const width = gridEl ? gridEl.clientWidth : 900;
    const effectiveRow = rowPx > 0 ? rowPx : 48;
    return {
      colUnit: (width + gapPx) / GRID_COLS,
      rowUnit: effectiveRow + gapPx,
    };
  };

  const cursorForEdge = (edge: ResizeEdge): string => {
    if (edge === 'n' || edge === 's') return 'ns-resize';
    if (edge === 'e' || edge === 'w') return 'ew-resize';
    if (edge === 'nw' || edge === 'se') return 'nwse-resize';
    return 'nesw-resize';
  };

  const startResize = (
    tileId: OverviewTileId,
    edge: ResizeEdge,
    e: ReactPointerEvent<HTMLElement>,
  ): void => {
    if (e.button !== 0 || !isGridViewport) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture failures.
    }
    const { colUnit, rowUnit } = measureGridUnits();
    interactionRef.current = {
      kind: 'resize',
      tileId,
      edge,
      startX: e.clientX,
      startY: e.clientY,
      startTiles: layout.tiles,
      colUnit,
      rowUnit,
    };
    previewTilesRef.current = layout.tiles;
    setPreviewTiles(layout.tiles);
    setActiveBadge({ kind: 'resize', tileId, edge });
    attachDragListeners(cursorForEdge(edge));
  };

  const startMove = (tileId: OverviewTileId, e: ReactPointerEvent<HTMLButtonElement>): void => {
    if (e.button !== 0 || !isGridViewport) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture failures.
    }
    const { colUnit, rowUnit } = measureGridUnits();
    interactionRef.current = {
      kind: 'move',
      tileId,
      startX: e.clientX,
      startY: e.clientY,
      startTiles: layout.tiles,
      colUnit,
      rowUnit,
    };
    previewTilesRef.current = layout.tiles;
    setPreviewTiles(layout.tiles);
    setActiveBadge({ kind: 'move', tileId });
    attachDragListeners('grabbing');
  };

  const startMobileResize = (
    tileId: OverviewTileId,
    e: ReactPointerEvent<HTMLButtonElement>,
  ): void => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture failures.
    }
    interactionRef.current = {
      kind: 'mobile-resize',
      tileId,
      startY: e.clientY,
      startTiles: layout.tiles,
    };
    previewTilesRef.current = layout.tiles;
    setPreviewTiles(layout.tiles);
    setActiveBadge({ kind: 'mobile-resize', tileId, edge: 's' });
    attachDragListeners('ns-resize');
  };

  const startRailResize = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 || !isLgViewport) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture failures.
    }
    interactionRef.current = {
      kind: 'rail',
      startX: e.clientX,
      startWidth: liveRailWidthRef.current,
    };
    setActiveBadge({ kind: 'rail' });
    attachDragListeners('col-resize');
  };

  const handleCornerKeyDown = (
    tileId: OverviewTileId,
    e: KeyboardEvent<HTMLButtonElement>,
  ): void => {
    let dw = 0;
    let dh = 0;
    if (e.key === 'ArrowRight') dw = 1;
    else if (e.key === 'ArrowLeft') dw = -1;
    else if (e.key === 'ArrowDown') dh = 1;
    else if (e.key === 'ArrowUp') dh = -1;
    else return;

    e.preventDefault();
    const current = layout.tiles[tileId];
    const edge: ResizeEdge = dw !== 0 && dh !== 0 ? 'se' : dw !== 0 ? 'e' : 's';
    const candidate = clampTileRect({ ...current, w: current.w + dw, h: current.h + dh });
    const nextTiles = resolveTileResize(layout.tiles, tileId, candidate, edge);
    if (!tilesEqual(nextTiles, layout.tiles)) {
      if (isGridViewport && !prefersReducedMotion()) {
        const els = OVERVIEW_TILE_IDS.map((id) => tileRefs.current[id]).filter(
          (el): el is HTMLDivElement => el !== null,
        );
        if (els.length > 0) {
          const state = Flip.getState(els);
          onCommitTiles(nextTiles);
          requestAnimationFrame(() => {
            Flip.from(state, {
              duration: 0.2,
              ease: 'power3.out',
              overwrite: 'auto',
              clearProps: 'transform',
            });
          });
          return;
        }
      }
      onCommitTiles(nextTiles);
    }
  };

  const displayedTiles = previewTiles ?? layout.tiles;
  const maxRow = useMemo(() => {
    let max = DEFAULT_GRID_ROWS;
    for (const id of OVERVIEW_TILE_IDS) {
      const rect = displayedTiles[id];
      const bottom = rect.y + rect.h;
      if (bottom > max) max = bottom;
    }
    return max;
  }, [displayedTiles]);

  const sortedMobileIds = useMemo(() => {
    return [...OVERVIEW_TILE_IDS].sort((a, b) => {
      const ra = displayedTiles[a];
      const rb = displayedTiles[b];
      if (ra.y !== rb.y) return ra.y - rb.y;
      if (ra.x !== rb.x) return ra.x - rb.x;
      return a.localeCompare(b);
    });
  }, [displayedTiles]);

  const showBlueprint =
    isGridViewport &&
    (customizeMode || activeBadge?.kind === 'resize' || activeBadge?.kind === 'move');

  const blueprintRows = Math.min(maxRow, MAX_TILE_H + 6);
  const blueprintCount = blueprintRows * GRID_COLS;

  const activeGhostRect =
    isGridViewport &&
    activeBadge?.tileId &&
    (activeBadge.kind === 'resize' || activeBadge.kind === 'move')
      ? displayedTiles[activeBadge.tileId]
      : null;

  const railWidthStyle = isLgViewport
    ? ({ '--rail-w': `${liveRailWidth}px` } as React.CSSProperties)
    : undefined;

  return (
    <div
      style={railWidthStyle}
      className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail-w,360px)] bg-[var(--bg-canvas)] transition-[background-color] duration-200 ease-out"
    >
      <main
        ref={mainRef}
        className="klein-draft-canvas flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 lg:p-5"
      >
        {isGridViewport ? (
          <div
            ref={gridRef}
            className="relative grid"
            style={{
              gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
              gap: `${gapPx}px`,
              ...(rowPx > 0
                ? { gridAutoRows: `${rowPx}px`, minHeight: '100%' }
                : { gridTemplateRows: `repeat(${DEFAULT_GRID_ROWS}, minmax(36px, 1fr))`, height: '100%' }),
            }}
          >
            {showBlueprint && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid z-0"
                style={{
                  gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
                  gap: `${gapPx}px`,
                  gridTemplateRows: `repeat(${blueprintRows}, ${rowPx > 0 ? `${rowPx}px` : 'minmax(36px, 1fr)'})`,
                }}
              >
                {Array.from({ length: blueprintCount }, (_, idx) => (
                  <div key={idx} className="overview-blueprint-cell" />
                ))}
              </div>
            )}

            {activeGhostRect && (
              <div
                aria-hidden="true"
                className="pointer-events-none z-20 rounded-[var(--radius-card)] border-2 border-dashed border-[var(--accent)] bg-[var(--accent-soft)]/50"
                style={{
                  gridColumn: `${activeGhostRect.x + 1} / span ${activeGhostRect.w}`,
                  gridRow: `${activeGhostRect.y + 1} / span ${activeGhostRect.h}`,
                }}
              />
            )}

            {OVERVIEW_TILE_IDS.map((id) => {
              const rect = displayedTiles[id];
              const isActive = activeBadge?.tileId === id;
              return (
                <div
                  key={id}
                  ref={(el) => {
                    tileRefs.current[id] = el;
                  }}
                  data-tile-id={id}
                  data-customize={customizeMode ? 'true' : 'false'}
                  data-active={isActive ? 'true' : 'false'}
                  className="tile-frame group/tile relative z-10 min-w-0 min-h-0 flex flex-col"
                  style={{
                    gridColumn: `${rect.x + 1} / span ${rect.w}`,
                    gridRow: `${rect.y + 1} / span ${rect.h}`,
                  }}
                >
                  <button
                    type="button"
                    data-active={isActive && activeBadge?.kind === 'move' ? 'true' : 'false'}
                    onPointerDown={(e) => startMove(id, e)}
                    aria-label={`Move ${TILE_LABELS[id]} tile`}
                    title="Drag to move tile"
                    className="tile-drag-pill"
                  >
                    <GripHorizontal size={12} strokeWidth={2} aria-hidden="true" />
                  </button>

                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2 right-2 z-30 px-1.5 py-0.5 rounded-[6px] border border-[var(--accent)]/60 bg-[var(--bg-surface-solid)] text-[10.5px] font-medium font-mono-tabular text-[var(--accent)] shadow-sm"
                    >
                      {activeBadge?.kind === 'move' ? 'Move' : `${rect.w}×${rect.h}`}
                    </span>
                  )}

                  {tileNodes[id]}

                  {EDGE_HANDLES.map((h) => (
                    <div
                      key={h.edge}
                      aria-hidden="true"
                      className={h.className}
                      onPointerDown={(e) => startResize(id, h.edge, e)}
                    />
                  ))}

                  {CORNER_HANDLES.map((h) => (
                    <div
                      key={h.edge}
                      aria-hidden="true"
                      className={h.className}
                      onPointerDown={(e) => startResize(id, h.edge, e)}
                    />
                  ))}

                  <button
                    type="button"
                    aria-label={`Resize ${TILE_LABELS[id]} tile`}
                    title="Drag or use arrow keys to resize"
                    onPointerDown={(e) => startResize(id, 'se', e)}
                    onKeyDown={(e) => handleCornerKeyDown(id, e)}
                    className="tile-resize-corner tile-resize-se"
                  >
                    <span aria-hidden="true" className="tile-resize-se-tick" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {sortedMobileIds.map((id) => {
              const rect = displayedTiles[id];
              const isActive = activeBadge?.tileId === id;
              return (
                <div
                  key={id}
                  data-tile-id={id}
                  data-customize={customizeMode ? 'true' : 'false'}
                  data-active={isActive ? 'true' : 'false'}
                  className="tile-frame group/tile relative flex flex-col min-w-0"
                  style={{ height: `${Math.max(220, rect.h * MOBILE_ROW_PX)}px` }}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2 right-2 z-30 px-1.5 py-0.5 rounded-[6px] border border-[var(--accent)]/60 bg-[var(--bg-surface-solid)] text-[10.5px] font-medium font-mono-tabular text-[var(--accent)] shadow-sm"
                    >
                      {`${rect.w}×${rect.h}`}
                    </span>
                  )}

                  {tileNodes[id]}

                  <button
                    type="button"
                    aria-label={`Resize ${TILE_LABELS[id]} height`}
                    title="Drag to resize height"
                    onPointerDown={(e) => startMobileResize(id, e)}
                    className="tile-mobile-resize"
                  >
                    <span aria-hidden="true" className="tile-mobile-resize-bar" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <aside className="relative min-h-[420px] lg:min-h-0 flex flex-col pb-[env(safe-area-inset-bottom)] lg:pb-0">
        {isLgViewport && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize timer rail"
            aria-valuenow={liveRailWidth}
            aria-valuemin={MIN_RAIL_WIDTH}
            aria-valuemax={MAX_RAIL_WIDTH}
            title="Drag to resize rail · Double-click to reset"
            data-active={activeBadge?.kind === 'rail' ? 'true' : 'false'}
            onPointerDown={startRailResize}
            onDoubleClick={() => {
              liveRailWidthRef.current = DEFAULT_RAIL_WIDTH;
              setLiveRailWidth(DEFAULT_RAIL_WIDTH);
              onCommitRailWidth(DEFAULT_RAIL_WIDTH);
            }}
            className="rail-resize-handle"
          />
        )}

        {activeBadge?.kind === 'rail' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 z-30 px-1.5 py-0.5 rounded-[6px] border border-white/40 bg-[#0F172A]/85 text-[10.5px] font-medium font-mono-tabular text-white shadow-sm"
          >
            {liveRailWidth}px
          </span>
        )}

        {pomodoroNode}
      </aside>
    </div>
  );
}

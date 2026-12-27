import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
} from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { burstFromElement } from '../lib/burst';
import { gsap, isFinePointer, prefersReducedMotion, useGSAP } from '../lib/gsapSetup';
import { computeVelocityTilt, useMagneticRef } from '../lib/interactions';
import {
  BUILT_IN_ROADMAPS,
  computeRoadmapStats,
  getRoadmapNodeIds,
  toRoadmapDefinition,
  type RoadmapBranchGroup,
  type RoadmapDefinition,
  type RoadmapTopic,
} from '../lib/roadmaps';
import type { CustomRoadmap, RoadmapNodeStatus } from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { SegmentedControl, type SegmentOption } from './SegmentedControl';
import { SkeletonHandoff } from './SkeletonHandoff';

type StatusFilter = 'all' | RoadmapNodeStatus;

const HOLD_RESET_MS = 650;

function progressTheme(percent: number): { color: string; glow: string } {
  if (percent >= 100) return { color: '#10B981', glow: 'rgba(16, 185, 129, 0.72)' };
  if (percent >= 50) return { color: '#F59E0B', glow: 'rgba(245, 158, 11, 0.65)' };
  if (percent >= 25) return { color: '#06B6D4', glow: 'rgba(6, 182, 212, 0.62)' };
  return { color: '#3B82F6', glow: 'rgba(59, 130, 246, 0.55)' };
}

function StatusPopover(props: {
  status: RoadmapNodeStatus | undefined;
  align: 'left' | 'center' | 'right';
  onSelect: (next: RoadmapNodeStatus | null, el: HTMLButtonElement) => void;
}): JSX.Element {
  const { status, align, onSelect } = props;
  const alignClass =
    align === 'left'
      ? 'left-0 origin-bottom-left'
      : align === 'right'
        ? 'right-0 origin-bottom-right'
        : 'left-1/2 -translate-x-1/2 origin-bottom';

  return (
    <div
      role="menu"
      aria-label="Set topic status"
      onClick={(e) => e.stopPropagation()}
      className={`roadmap-popover popover-surface absolute bottom-[calc(100%+8px)] ${alignClass} z-50 hidden sm:inline-flex items-stretch rounded-[10px] border-[1.5px] border-[var(--border-hover)] overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.42)] whitespace-nowrap`}
    >
      <button
        type="button"
        role="menuitemradio"
        aria-checked={status === 'learning'}
        onClick={(e) => onSelect(status === 'learning' ? null : 'learning', e.currentTarget)}
        className={`emil-press px-3 py-2 inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer border-r border-[var(--border-hairline)] ${
          status === 'learning'
            ? 'bg-violet-500/20 text-violet-300'
            : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
        }`}
      >
        <BookOpen size={13.5} strokeWidth={2} className="text-violet-400" aria-hidden="true" />
        <span>Learning</span>
      </button>

      <button
        type="button"
        role="menuitemradio"
        aria-checked={status === 'done'}
        onClick={(e) => onSelect(status === 'done' ? null : 'done', e.currentTarget)}
        className={`emil-press px-3 py-2 inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer border-r border-[var(--border-hairline)] ${
          status === 'done'
            ? 'bg-emerald-500/20 text-emerald-300'
            : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
        }`}
      >
        <Check size={14} strokeWidth={2.5} className="text-emerald-400" aria-hidden="true" />
        <span>Done</span>
      </button>

      <button
        type="button"
        role="menuitemradio"
        aria-checked={status === 'skip'}
        onClick={(e) => onSelect(status === 'skip' ? null : 'skip', e.currentTarget)}
        className={`emil-press px-3 py-2 inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer ${
          status === 'skip'
            ? 'bg-slate-500/25 text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
        }`}
      >
        <X size={13.5} strokeWidth={2.2} className="text-[var(--text-muted)]" aria-hidden="true" />
        <span>Skip</span>
      </button>
    </div>
  );
}

function HoldToResetButton(props: {
  disabled: boolean;
  onReset: () => void;
}): JSX.Element {
  const { disabled, onReset } = props;
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancel = (): void => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => cancel, []);

  const start = (): void => {
    if (disabled) return;
    cancel();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onReset();
    }, HOLD_RESET_MS);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      data-holding={holding ? 'true' : 'false'}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onReset();
        }
      }}
      title="Hold to reset roadmap progress"
      aria-label="Hold to reset progress"
      className="emil-press emil-hold-btn relative overflow-hidden h-8 sm:h-7 px-2.5 rounded-full border border-[var(--border-hairline)] hover:border-[var(--rose)]/45 bg-[var(--bg-surface)] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--rose)] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer select-none touch-none whitespace-nowrap"
    >
      <span
        aria-hidden="true"
        className="emil-hold-fill pointer-events-none absolute inset-0 bg-[var(--rose)]/25"
      />
      <RotateCcw size={11.5} strokeWidth={1.85} className="relative z-10" aria-hidden="true" />
      <span className="relative z-10">Reset</span>
    </button>
  );
}

export function RoadmapsView(props: {
  progress: Record<string, RoadmapNodeStatus>;
  customRoadmaps: CustomRoadmap[];
  onBack: () => void;
  onSetNodeStatus: (nodeId: string, status: RoadmapNodeStatus | null) => void;
  onResetProgress: (nodeIds: string[]) => void;
  onAddRoadmap: (title: string, subtitle?: string) => string;
  onAddMilestone: (
    roadmapId: string,
    title: string,
    phase: string | undefined,
    leftLabels: string[],
    rightLabels: string[],
  ) => void;
  onDeleteRoadmap: (roadmapId: string) => void;
  onDeleteMilestone: (roadmapId: string, milestoneId: string) => void;
}): JSX.Element {
  const {
    progress,
    customRoadmaps,
    onBack,
    onSetNodeStatus,
    onResetProgress,
    onAddRoadmap,
    onAddMilestone,
    onDeleteRoadmap,
    onDeleteMilestone,
  } = props;

  const allRoadmaps = useMemo<RoadmapDefinition[]>(
    () => [...BUILT_IN_ROADMAPS, ...customRoadmaps.map(toRoadmapDefinition)],
    [customRoadmaps],
  );

  const [selectedId, setSelectedId] = useState<string>(BUILT_IN_ROADMAPS[0]!.id);
  const [openNodeId, setOpenNodeId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const newRoadmapBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.25, maxPx: 5 });
  const addMilestoneBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.24, maxPx: 5 });
  const nodeTiltRef = useRef<{ x: number; y: number; t: number }>({ x: 0, y: 0, t: 0 });

  const [creatingRoadmap, setCreatingRoadmap] = useState(false);
  const [newRmTitle, setNewRmTitle] = useState('');
  const [newRmSubtitle, setNewRmSubtitle] = useState('');

  const [addingMilestone, setAddingMilestone] = useState(false);
  const [mTitle, setMTitle] = useState('');
  const [mPhase, setMPhase] = useState('');
  const [mLeft, setMLeft] = useState('');
  const [mRight, setMRight] = useState('');

  const diagramRef = useRef<HTMLDivElement>(null);
  const barTrackRef = useRef<HTMLDivElement>(null);
  const barFillRef = useRef<HTMLDivElement>(null);
  const barSheenRef = useRef<HTMLSpanElement>(null);
  const prevPercentRef = useRef<number>(0);
  const prevRoadmapIdRef = useRef<string>(BUILT_IN_ROADMAPS[0]!.id);

  const activeRoadmap =
    allRoadmaps.find((rm) => rm.id === selectedId) ?? BUILT_IN_ROADMAPS[0]!;

  const stats = useMemo(
    () => computeRoadmapStats(activeRoadmap, progress),
    [activeRoadmap, progress],
  );
  const nodeLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of activeRoadmap.milestones) {
      map.set(m.id, m.title);
      for (const side of [m.left, m.right]) {
        if (!side) continue;
        for (const row of side.rows) {
          for (const topic of row) map.set(topic.id, topic.label);
        }
      }
    }
    return map;
  }, [activeRoadmap]);
  const theme = progressTheme(stats.percent);

  useEffect(() => {
    if (!openNodeId) return;
    const onPointerDown = (): void => setOpenNodeId(null);
    const onKeyDown = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setOpenNodeId(null);
        return;
      }
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'l') {
        onSetNodeStatus(openNodeId, 'learning');
        setOpenNodeId(null);
      } else if (key === '2' || key === 'd') {
        onSetNodeStatus(openNodeId, 'done');
        setOpenNodeId(null);
      } else if (key === '3' || key === 's') {
        onSetNodeStatus(openNodeId, 'skip');
        setOpenNodeId(null);
      } else if (key === '0' || key === 'backspace') {
        onSetNodeStatus(openNodeId, null);
        setOpenNodeId(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openNodeId, onSetNodeStatus]);

  useGSAP(
    () => {
      const prevId = prevRoadmapIdRef.current;
      prevRoadmapIdRef.current = activeRoadmap.id;
      if (prevId === activeRoadmap.id) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-rm-row]', {
          y: 10,
          autoAlpha: 0,
          duration: 0.3,
          stagger: 0.022,
          ease: 'power3.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: diagramRef, dependencies: [activeRoadmap.id] },
  );

  useEffect(() => {
    const prev = prevPercentRef.current;
    prevPercentRef.current = stats.percent;
    if (prefersReducedMotion()) return;

    if (barFillRef.current) {
      gsap.fromTo(
        barFillRef.current,
        { scaleX: prev / 100, boxShadow: `0 0 18px 2px ${theme.glow}` },
        {
          scaleX: stats.percent / 100,
          boxShadow: stats.percent > 0 ? `0 0 10px 0px ${theme.glow}` : '0 0 0px 0px transparent',
          duration: 0.48,
          ease: stats.percent > prev ? 'back.out(1.25)' : 'power3.out',
          overwrite: 'auto',
        },
      );
    }
    if (barTrackRef.current && stats.percent !== prev) {
      gsap.fromTo(
        barTrackRef.current,
        { scaleY: 1.45 },
        { scaleY: 1, duration: 0.35, ease: 'power2.out', overwrite: 'auto' },
      );
    }
    if (stats.percent > 0 && stats.percent > prev && barSheenRef.current) {
      gsap.fromTo(
        barSheenRef.current,
        { xPercent: -130, opacity: 0.95 },
        { xPercent: 250, opacity: 0, duration: 0.62, ease: 'power2.out', overwrite: 'auto' },
      );
    }
  }, [stats.percent, theme.glow]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchesFilter = (id: string, label: string): boolean => {
    const st = progress[id];
    if (statusFilter !== 'all' && st !== statusFilter) return false;
    if (normalizedQuery && !label.toLowerCase().includes(normalizedQuery)) return false;
    return true;
  };

  const handleSelectStatus = (
    nodeId: string,
    next: RoadmapNodeStatus | null,
    el: HTMLButtonElement,
  ): void => {
    onSetNodeStatus(nodeId, next);
    setOpenNodeId(null);
    if (next === 'done') {
      burstFromElement(el, {
        count: 12,
        colors: ['#10B981', '#34D399', '#FACC15'],
        velocityMin: 75,
        velocityMax: 180,
      });
    }
  };

  const handleCreateRoadmap = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const title = newRmTitle.trim();
    if (!title) return;
    const id = onAddRoadmap(title, newRmSubtitle.trim() || undefined);
    setSelectedId(id);
    setNewRmTitle('');
    setNewRmSubtitle('');
    setCreatingRoadmap(false);
    setAddingMilestone(true);
  };

  const handleAddMilestone = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const title = mTitle.trim();
    if (!title) return;
    const splitCsv = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    onAddMilestone(
      activeRoadmap.id,
      title,
      mPhase.trim() || undefined,
      splitCsv(mLeft),
      splitCsv(mRight),
    );
    setMTitle('');
    setMPhase('');
    setMLeft('');
    setMRight('');
    setAddingMilestone(false);
  };

  const statusOptions = useMemo<ReadonlyArray<SegmentOption<StatusFilter>>>(
    () => [
      { value: 'all', label: 'All', count: stats.total },
      { value: 'learning', label: 'Learning', count: stats.learning },
      { value: 'done', label: 'Done', count: stats.done },
      { value: 'skip', label: 'Skip', count: stats.skipped },
    ],
    [stats.total, stats.learning, stats.done, stats.skipped],
  );

  const handleMilestoneTiltMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (prefersReducedMotion() || !isFinePointer()) return;
    const prev = nodeTiltRef.current;
    if (prev.t === 0) {
      nodeTiltRef.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      return;
    }
    const dt = Math.max(8, e.timeStamp - prev.t);
    const vx = (e.clientX - prev.x) / dt;
    const vy = (e.clientY - prev.y) / dt;
    nodeTiltRef.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    const { rotateX, rotateY } = computeVelocityTilt(vx, vy, 4.5);
    gsap.to(e.currentTarget, {
      rotateX,
      rotateY,
      transformPerspective: 800,
      duration: 0.24,
      ease: 'power3.out',
      overwrite: 'auto',
    });
  };

  const handleMilestoneTiltLeave = (e: React.PointerEvent<HTMLDivElement>): void => {
    nodeTiltRef.current = { x: 0, y: 0, t: 0 };
    if (prefersReducedMotion() || !isFinePointer()) return;
    gsap.to(e.currentTarget, {
      rotateX: 0,
      rotateY: 0,
      duration: 0.36,
      ease: 'power3.out',
      overwrite: 'auto',
    });
  };

  const renderNodeButton = (
    node: RoadmapTopic,
    kind: 'milestone' | 'topic',
    align: 'left' | 'center' | 'right',
    extraClass = '',
  ): JSX.Element => {
    const status = progress[node.id];
    const isOpen = openNodeId === node.id;
    const matches = matchesFilter(node.id, node.label);

    return (
      <div
        key={node.id}
        className={`relative ${isOpen ? 'z-40' : 'z-10'} ${extraClass}`}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerMove={kind === 'milestone' ? handleMilestoneTiltMove : undefined}
        onPointerLeave={kind === 'milestone' ? handleMilestoneTiltLeave : undefined}
      >
        <button
          type="button"
          data-node-status={status ?? 'none'}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          onClick={() => setOpenNodeId(isOpen ? null : node.id)}
          className={`emil-press w-full px-2 sm:px-3 py-2 rounded-[8px] text-center leading-snug cursor-pointer inline-flex items-center justify-center gap-1.5 ${
            kind === 'milestone'
              ? 'roadmap-milestone-node text-[12.5px] font-semibold min-h-[42px] sm:min-h-[38px]'
              : 'roadmap-topic-node text-[12px] font-medium min-h-[38px] sm:min-h-[34px]'
          } ${matches ? 'opacity-100' : 'opacity-25'} ${
            isOpen ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-canvas)]' : ''
          }`}
        >
          {status === 'learning' && (
            <BookOpen size={12} strokeWidth={2.2} className="shrink-0 opacity-90" aria-hidden="true" />
          )}
          {status === 'done' && (
            <Check size={12.5} strokeWidth={2.6} className="shrink-0 opacity-95" aria-hidden="true" />
          )}
          {status === 'skip' && (
            <X size={12} strokeWidth={2.2} className="shrink-0 opacity-80" aria-hidden="true" />
          )}
          <span className={status === 'done' || status === 'skip' ? 'line-through decoration-1' : ''}>
            {node.label}
          </span>
        </button>

        {isOpen && (
          <StatusPopover
            status={status}
            align={align}
            onSelect={(next, el) => handleSelectStatus(node.id, next, el)}
          />
        )}
      </div>
    );
  };

  const renderBranch = (
    group: RoadmapBranchGroup,
    side: 'left' | 'right',
  ): JSX.Element => {
    const content = (
      <div className="flex flex-col gap-1.5 w-full">
        {group.title && (
          <div className="text-center text-[11.5px] font-semibold tracking-[-0.01em] text-[var(--text-secondary)] mb-1">
            {group.title}
          </div>
        )}
        {group.rows.map((row, rowIdx) => (
          <div
            key={rowIdx}
            className={`grid gap-1.5 ${
              row.length === 3
                ? 'grid-cols-3'
                : row.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
            }`}
          >
            {row.map((topic, colIdx) => {
              const align =
                row.length > 1
                  ? colIdx === 0
                    ? 'left'
                    : colIdx === row.length - 1
                      ? 'right'
                      : 'center'
                  : side === 'left'
                    ? 'left'
                    : 'right';
              return renderNodeButton(topic, 'topic', align);
            })}
          </div>
        ))}
      </div>
    );

    if (group.boxed) {
      return (
        <div className="roadmap-group-box p-3 w-full md:max-w-[320px]">{content}</div>
      );
    }
    return <div className="w-full md:max-w-[300px]">{content}</div>;
  };

  const hasAnyProgress = stats.done + stats.learning + stats.skipped > 0;

  return (
    <section aria-label="Roadmaps" className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      {/* Sticky Top Control Bar + Glowing Progress Track */}
      <div className="apple-glass-chrome relative lg:sticky lg:top-0 z-20 lg:z-30 border-b border-[var(--border-hairline)] shrink-0">
        <div className="max-w-[1160px] mx-auto px-3 sm:px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0 w-full lg:w-auto lg:flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to overview"
              className="emil-press touch-hit h-8 w-8 sm:h-7 sm:w-7 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft size={15} strokeWidth={1.9} aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
              {allRoadmaps.map((rm) => {
                const active = rm.id === activeRoadmap.id;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedId(rm.id);
                      setOpenNodeId(null);
                      setAddingMilestone(false);
                    }}
                    className={`emil-press h-8 sm:h-7 px-3 rounded-full border text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {rm.title}
                  </button>
                );
              })}

              <button
                ref={newRoadmapBtnRef}
                type="button"
                onClick={() => setCreatingRoadmap((v) => !v)}
                className="emil-press h-8 sm:h-7 px-2.5 rounded-full border border-dashed border-[var(--border-hover)] bg-transparent hover:bg-[var(--bg-elevated)] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus size={12.5} strokeWidth={2} aria-hidden="true" />
                <span>New</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
            <div className="overflow-x-auto no-scrollbar max-w-full">
              <SegmentedControl
                options={statusOptions}
                value={statusFilter}
                onChange={setStatusFilter}
                ariaLabel="Filter topics by status"
                compact
              />
            </div>

            <div className="relative flex-1 min-w-[130px] sm:flex-none sm:w-48">
              <Search
                size={12.5}
                strokeWidth={1.7}
                className={`pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 transition-colors duration-150 ${
                  searchFocused || query.length > 0
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-muted)]'
                }`}
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search topics..."
                aria-label="Search roadmap topics"
                className={`h-8 sm:h-7 w-full pl-7 ${
                  query.length > 0 ? 'pr-7' : 'pr-2.5'
                } rounded-full border bg-[var(--bg-surface)] text-[11.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden transition-[border-color,box-shadow] duration-150 ${
                  searchFocused
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
                    : 'border-[var(--border-hairline)]'
                }`}
              />
              {query.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setQuery('')}
                  className="emil-enter emil-press absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <X size={11} strokeWidth={2.2} aria-hidden="true" />
                </button>
              )}
            </div>

            <HoldToResetButton
              disabled={!hasAnyProgress}
              onReset={() => onResetProgress(getRoadmapNodeIds(activeRoadmap))}
            />

            {!activeRoadmap.builtIn && (
              <button
                type="button"
                onClick={() => {
                  onDeleteRoadmap(activeRoadmap.id);
                  setSelectedId(BUILT_IN_ROADMAPS[0]!.id);
                }}
                aria-label={`Delete roadmap ${activeRoadmap.title}`}
                title="Delete custom roadmap"
                className="emil-press h-8 w-8 sm:h-7 sm:w-7 rounded-full border border-[var(--border-hairline)] hover:border-[var(--rose)]/50 text-[var(--text-muted)] hover:text-[var(--rose)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Trash2 size={12.5} strokeWidth={1.65} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Glowing Progress Summary Strip */}
        <div className="max-w-[1160px] mx-auto px-3 sm:px-4 lg:px-6 pb-2.5 flex items-center gap-3">
          <span
            className="px-2 py-0.5 rounded-full text-[10.5px] font-bold tracking-[0.02em] shrink-0"
            style={{ backgroundColor: `${theme.color}26`, color: theme.color }}
          >
            <AnimatedNumber value={stats.percent} suffix="% DONE" />
          </span>
          <div
            ref={barTrackRef}
            aria-hidden="true"
            className="relative flex-1 h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden"
            style={{ boxShadow: stats.percent > 0 ? `0 0 8px 0px ${theme.glow}` : 'none' }}
          >
            <div
              ref={barFillRef}
              className="relative h-full w-full origin-left rounded-full overflow-hidden"
              style={{
                transform: `scaleX(${stats.percent / 100})`,
                backgroundColor: theme.color,
                transition: 'background-color 220ms ease',
              }}
            >
              <span
                ref={barSheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-0 bg-gradient-to-r from-transparent via-white/85 to-transparent"
              />
            </div>
          </div>
          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
            <AnimatedNumber value={stats.done} /> / {stats.total}
          </span>
        </div>
      </div>

      {/* Scrollable Roadmap Diagram Canvas */}
      <div className="flex-1 min-h-0 lg:overflow-y-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 pb-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] sm:pb-10">
        <SkeletonHandoff triggerKey={activeRoadmap.id} variant="roadmap">
        <div className="max-w-[1120px] mx-auto flex flex-col gap-6">
          {/* Create Custom Roadmap Inline Sheet */}
          {creatingRoadmap && (
            <form
              onSubmit={handleCreateRoadmap}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setCreatingRoadmap(false);
              }}
              className="emil-enter arch-card p-4 max-w-[540px] mx-auto w-full flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  Create custom roadmap
                </h2>
                <button
                  type="button"
                  onClick={() => setCreatingRoadmap(false)}
                  aria-label="Close"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                required
                value={newRmTitle}
                onChange={(e) => setNewRmTitle(e.target.value)}
                placeholder="Roadmap title (e.g. System Design, Rust, ML Ops)"
                className="h-8 px-3 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
              <input
                type="text"
                value={newRmSubtitle}
                onChange={(e) => setNewRmSubtitle(e.target.value)}
                placeholder="Subtitle (optional)"
                className="h-8 px-3 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreatingRoadmap(false)}
                  className="emil-press h-7 px-3 rounded-full text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="emil-press h-7 px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12px] font-semibold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          )}

          {/* Top Diagram Header (Related Roadmaps + Center Title + Status Legend) */}
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px_minmax(0,1fr)] items-start gap-4">
            <div className="hidden md:flex justify-end md:order-1">
              {activeRoadmap.related && activeRoadmap.related.length > 0 && (
                <div className="roadmap-group-box p-3.5 w-full max-w-[260px]">
                  <div className="text-[11.5px] font-semibold text-[var(--text-primary)] mb-2">
                    Related Roadmaps
                  </div>
                  <ul className="flex flex-col gap-1.5">
                    {activeRoadmap.related.map((label) => (
                      <li
                        key={label}
                        className="flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)]"
                      >
                        <CheckCircle2
                          size={12.5}
                          strokeWidth={1.85}
                          className="text-[var(--text-muted)] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="order-1 md:order-2 text-center flex flex-col items-center gap-1.5 py-2">
              <div className="h-6 border-l-2 border-dotted border-[var(--accent)]/60" aria-hidden="true" />
              <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] leading-tight text-[var(--text-primary)]">
                {activeRoadmap.title}
              </h1>
              <p className="text-[12px] text-[var(--text-muted)] max-w-[260px]">
                {activeRoadmap.subtitle}
              </p>
            </div>

            <div className="order-2 md:order-3 flex justify-center md:justify-start">
              <div className="roadmap-group-box p-3 md:p-3.5 w-full md:max-w-[260px]">
                <div className="text-[11.5px] font-semibold text-[var(--text-primary)] mb-2 text-center md:text-left">
                  Select any node to update
                </div>
                <div className="flex flex-row flex-wrap justify-center gap-x-4 gap-y-1.5 md:flex-col text-[11.5px]">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="w-3 h-3 rounded-[4px] bg-violet-500/35 border border-violet-400" />
                    Learning <span className="fine-pointer-only font-mono-tabular text-[10px] text-[var(--text-muted)] md:ml-auto">key 1</span>
                  </span>
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="w-3 h-3 rounded-[4px] bg-emerald-500/30 border border-emerald-400" />
                    Done <span className="fine-pointer-only font-mono-tabular text-[10px] text-[var(--text-muted)] md:ml-auto">key 2</span>
                  </span>
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="w-3 h-3 rounded-[4px] bg-slate-500/20 border border-slate-400/50" />
                    Skip <span className="fine-pointer-only font-mono-tabular text-[10px] text-[var(--text-muted)] md:ml-auto">key 3</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Central Spine & Milestones */}
          <div ref={diagramRef} className="relative flex flex-col gap-6 pb-10">
            {activeRoadmap.milestones.length > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none hidden md:block absolute left-1/2 -translate-x-1/2 top-0 bottom-4 w-[2.5px] bg-[var(--accent)]/80 rounded-full"
              />
            )}

            {activeRoadmap.milestones.length === 0 && (
              <div className="arch-card p-8 text-center max-w-[440px] mx-auto">
                <p className="text-[13.5px] font-medium text-[var(--text-secondary)]">
                  No milestones yet
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1">
                  Add your first milestone below to start building this roadmap.
                </p>
              </div>
            )}

            {activeRoadmap.milestones.map((milestone) => (
              <div key={milestone.id} data-rm-row="" className="flex flex-col gap-4">
                {milestone.phase && (
                  <div className="relative z-10 flex justify-center pt-2">
                    <span className="px-4 py-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[12px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                      {milestone.phase}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)] items-center gap-0">
                  {/* Left Branch */}
                  <div className="flex flex-col md:flex-row items-center justify-center md:justify-end order-2 md:order-1">
                    {milestone.left && (
                      <>
                        <span
                          aria-hidden="true"
                          className="md:hidden h-3 w-[2px] bg-[var(--accent)]/60 mx-auto"
                        />
                        {renderBranch(milestone.left, 'left')}
                        <span
                          aria-hidden="true"
                          className="hidden md:block roadmap-dotted-h w-8 shrink-0"
                        />
                      </>
                    )}
                  </div>

                  {/* Center Spine Milestone Node */}
                  <div className="relative z-20 flex flex-col items-center gap-1.5 order-1 md:order-2">
                    <div className="w-full max-w-[260px] md:max-w-[220px]">
                      {renderNodeButton(
                        { id: milestone.id, label: milestone.title },
                        'milestone',
                        'center',
                      )}
                    </div>
                    {milestone.badge && (
                      <span className="px-2.5 py-1 rounded-[6px] bg-[var(--accent)] text-white text-[11px] font-semibold shadow-[0_2px_10px_rgba(59,130,246,0.35)]">
                        {milestone.badge}
                      </span>
                    )}
                    {!activeRoadmap.builtIn && (
                      <button
                        type="button"
                        onClick={() => onDeleteMilestone(activeRoadmap.id, milestone.id)}
                        className="text-[10.5px] text-[var(--text-muted)] hover:text-[var(--rose)] cursor-pointer"
                      >
                        Remove milestone
                      </button>
                    )}
                  </div>

                  {/* Right Branch */}
                  <div className="flex flex-col md:flex-row items-center justify-center md:justify-start order-3">
                    {milestone.right && (
                      <>
                        <span
                          aria-hidden="true"
                          className="md:hidden h-3 w-[2px] bg-[var(--accent)]/60 mx-auto"
                        />
                        <span
                          aria-hidden="true"
                          className="hidden md:block roadmap-dotted-h w-8 shrink-0"
                        />
                        {renderBranch(milestone.right, 'right')}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Custom Roadmap Add Milestone Control */}
            {!activeRoadmap.builtIn && (
              <div className="relative z-20 flex justify-center pt-4">
                {addingMilestone ? (
                  <form
                    onSubmit={handleAddMilestone}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setAddingMilestone(false);
                    }}
                    className="emil-enter arch-card p-4 w-full max-w-[520px] flex flex-col gap-2.5"
                  >
                    <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                      Add milestone to {activeRoadmap.title}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        autoFocus
                        required
                        value={mTitle}
                        onChange={(e) => setMTitle(e.target.value)}
                        placeholder="Milestone title (center node)"
                        className="h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={mPhase}
                        onChange={(e) => setMPhase(e.target.value)}
                        placeholder="Phase heading (optional)"
                        className="h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      />
                    </div>
                    <input
                      type="text"
                      value={mLeft}
                      onChange={(e) => setMLeft(e.target.value)}
                      placeholder="Left topics (comma-separated, optional)"
                      className="h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                    />
                    <input
                      type="text"
                      value={mRight}
                      onChange={(e) => setMRight(e.target.value)}
                      placeholder="Right topics (comma-separated, optional)"
                      className="h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setAddingMilestone(false)}
                        className="emil-press h-7 px-3 rounded-full text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="emil-press h-7 px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12px] font-semibold cursor-pointer"
                      >
                        Add Milestone
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    ref={addMilestoneBtnRef}
                    type="button"
                    onClick={() => setAddingMilestone(true)}
                    className="emil-press h-8 px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-[0_0_14px_rgba(59,130,246,0.35)] cursor-pointer"
                  >
                    <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                    <span>Add Milestone</span>
                  </button>
                )}
              </div>
            )}

            {/* Related roadmaps footer bar (matching roadmap.sh) */}
            {activeRoadmap.related && activeRoadmap.related.length > 0 && (
              <div className="relative z-10 mt-2 roadmap-group-box p-4 max-w-[660px] mx-auto w-full text-center">
                <div className="text-[11.5px] font-medium text-[var(--text-muted)] mb-2.5">
                  Related tracks to explore next
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {activeRoadmap.related.map((label) => (
                    <span
                      key={label}
                      className="px-3 py-1.5 rounded-[8px] bg-[var(--accent)] text-white text-[12px] font-semibold"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        </SkeletonHandoff>
      </div>

      {/* Mobile Bottom Status Action Sheet */}
      {openNodeId && (
        <div
          role="menu"
          aria-label="Set topic status"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-50 sm:hidden roadmap-popover popover-surface rounded-[14px] border-[1.5px] border-[var(--border-hover)] p-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.55)] flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
              {nodeLabelById.get(openNodeId) ?? 'Topic'}
            </span>
            <button
              type="button"
              onClick={() => setOpenNodeId(null)}
              aria-label="Close status menu"
              className="emil-press w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0 cursor-pointer"
            >
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={progress[openNodeId] === 'learning'}
              onClick={(e) =>
                handleSelectStatus(
                  openNodeId,
                  progress[openNodeId] === 'learning' ? null : 'learning',
                  e.currentTarget,
                )
              }
              className={`emil-press min-h-[42px] px-2 rounded-[10px] border inline-flex items-center justify-center gap-1.5 text-[12.5px] font-medium cursor-pointer ${
                progress[openNodeId] === 'learning'
                  ? 'border-violet-400 bg-violet-500/20 text-violet-300'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 text-[var(--text-primary)]'
              }`}
            >
              <BookOpen size={14} strokeWidth={2} className="text-violet-400" aria-hidden="true" />
              <span>Learning</span>
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={progress[openNodeId] === 'done'}
              onClick={(e) =>
                handleSelectStatus(
                  openNodeId,
                  progress[openNodeId] === 'done' ? null : 'done',
                  e.currentTarget,
                )
              }
              className={`emil-press min-h-[42px] px-2 rounded-[10px] border inline-flex items-center justify-center gap-1.5 text-[12.5px] font-medium cursor-pointer ${
                progress[openNodeId] === 'done'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 text-[var(--text-primary)]'
              }`}
            >
              <Check size={14.5} strokeWidth={2.5} className="text-emerald-400" aria-hidden="true" />
              <span>Done</span>
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={progress[openNodeId] === 'skip'}
              onClick={(e) =>
                handleSelectStatus(
                  openNodeId,
                  progress[openNodeId] === 'skip' ? null : 'skip',
                  e.currentTarget,
                )
              }
              className={`emil-press min-h-[42px] px-2 rounded-[10px] border inline-flex items-center justify-center gap-1.5 text-[12.5px] font-medium cursor-pointer ${
                progress[openNodeId] === 'skip'
                  ? 'border-slate-400/60 bg-slate-500/25 text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 text-[var(--text-secondary)]'
              }`}
            >
              <X size={14} strokeWidth={2.2} className="text-[var(--text-muted)]" aria-hidden="true" />
              <span>Skip</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

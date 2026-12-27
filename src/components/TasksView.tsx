import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type JSX, type KeyboardEvent } from 'react';
import {
  ArrowUpDown,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  GripVertical,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatShortLocalDate,
  getDaysUntilLocalDate,
  getLocalDateKey,
} from '../lib/date';
import { Flip, gsap, prefersReducedMotion } from '../lib/gsapSetup';
import { useMagneticRef } from '../lib/interactions';
import type { Priority, Task } from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { SegmentedControl } from './SegmentedControl';

type SmartList = 'all' | 'today' | 'scheduled' | 'completed';
type PriorityFilter = 'all' | Priority;
type SortMode = 'priority' | 'due_date' | 'newest' | 'custom';

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

const PRIORITY_META: Record<
  Priority,
  { label: string; short: string; color: string; soft: string }
> = {
  high: { label: 'High', short: 'High', color: 'var(--rose)', soft: 'var(--rose-soft)' },
  medium: { label: 'Medium', short: 'Med', color: 'var(--amber)', soft: 'var(--amber-soft)' },
  low: { label: 'Low', short: 'Low', color: 'var(--emerald)', soft: 'var(--emerald-soft)' },
};

const SMART_TABS: ReadonlyArray<{ id: SmartList; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'completed', label: 'Completed' },
];

const HOLD_DELETE_MS = 650;

function formatDueText(
  dueDate: string,
  completed: boolean,
  now: Date
): { label: string; color: string } {
  const days = getDaysUntilLocalDate(dueDate, now);
  if (days === null || completed) {
    return { label: formatShortLocalDate(dueDate, now), color: 'var(--text-muted)' };
  }
  if (days < 0) {
    return { label: formatShortLocalDate(dueDate, now), color: 'var(--rose)' };
  }
  if (days === 0) {
    return { label: 'Today', color: 'var(--accent)' };
  }
  if (days === 1) {
    return { label: 'Tomorrow', color: 'var(--amber)' };
  }
  return { label: formatShortLocalDate(dueDate, now), color: 'var(--text-secondary)' };
}

function HoldToDeleteButton(props: {
  label: string;
  onDelete: () => void;
}): JSX.Element {
  const { label, onDelete } = props;
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancelHold = (): void => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => cancelHold, []);

  const startHold = (): void => {
    cancelHold();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onDelete();
    }, HOLD_DELETE_MS);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onDelete();
    }
  };

  return (
    <button
      type="button"
      data-holding={holding ? 'true' : 'false'}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={handleKeyDown}
      aria-label={`Hold to delete "${label}"`}
      title="Hold to delete"
      className="emil-press emil-hold-btn relative overflow-hidden h-8 w-8 sm:h-7 sm:w-7 rounded-[var(--radius-ctrl)] border border-transparent hover:border-[var(--rose)]/35 text-[var(--text-muted)] hover:text-[var(--rose)] inline-flex items-center justify-center cursor-pointer select-none touch-none"
    >
      <span
        aria-hidden="true"
        className="emil-hold-fill pointer-events-none absolute inset-0 bg-[var(--rose)]/25"
      />
      <Trash2 size={13} strokeWidth={1.65} className="relative z-10" aria-hidden="true" />
    </button>
  );
}

export function TasksView(props: {
  tasks: Task[];
  pinnedTaskId: string | null;
  onBack: () => void;
  onAdd: (title: string, priority: Priority, dueDate?: string, notes?: string) => void;
  onUpdate: (
    id: string,
    patch: { title: string; priority: Priority; dueDate?: string; notes?: string }
  ) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onClearCompleted: () => void;
  onPin: (id: string | null) => void;
  onReorder?: (sourceId: string, targetId: string, targetPriority?: Priority) => void;
}): JSX.Element {
  const {
    tasks,
    pinnedTaskId,
    onBack,
    onAdd,
    onUpdate,
    onToggle,
    onDelete,
    onClearCompleted,
    onPin,
    onReorder,
  } = props;

  const now = useMemo(() => new Date(), []);
  const todayKey = getLocalDateKey(now);

  const [smartList, setSmartList] = useState<SmartList>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('priority');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const newTaskBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.25, maxPx: 5 });
  const listWrapRef = useRef<HTMLUListElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const prevTabIdxRef = useRef<number>(0);

  const [composerOpen, setComposerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newDueDate, setNewDueDate] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const counts = useMemo(() => {
    let active = 0;
    let today = 0;
    let scheduled = 0;
    let completed = 0;
    const byPriority: Record<Priority, number> = { high: 0, medium: 0, low: 0 };

    for (const t of tasks) {
      if (t.completed) {
        completed++;
        continue;
      }
      active++;
      byPriority[t.priority]++;
      if (t.dueDate) {
        scheduled++;
        if (t.dueDate === todayKey) today++;
      }
    }
    return { active, today, scheduled, completed, byPriority };
  }, [tasks, todayKey]);

  const tabIndex = SMART_TABS.findIndex((t) => t.id === smartList);

  const visibleTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = tasks.filter((task) => {
      if (smartList === 'completed' && !task.completed) return false;
      if (smartList !== 'completed' && task.completed) return false;
      if (smartList === 'today' && task.dueDate !== todayKey) return false;
      if (smartList === 'scheduled' && !task.dueDate) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${task.title} ${task.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'custom') return filtered;

    return [...filtered].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (sortMode === 'due_date') {
        const ad = a.dueDate ?? '9999-99-99';
        const bd = b.dueDate ?? '9999-99-99';
        if (ad !== bd) return ad.localeCompare(bd);
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      }
      if (sortMode === 'newest') return b.createdAt - a.createdAt;
      const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (pDiff !== 0) return pDiff;
      const ad = a.dueDate ?? '9999-99-99';
      const bd = b.dueDate ?? '9999-99-99';
      if (ad !== bd) return ad.localeCompare(bd);
      return b.createdAt - a.createdAt;
    });
  }, [tasks, smartList, priorityFilter, query, sortMode, todayKey]);

  const listOrderSig = visibleTasks.map((t) => t.id).join('|');

  const captureFlip = (): void => {
    if (prefersReducedMotion() || !listWrapRef.current) return;
    const items = listWrapRef.current.querySelectorAll('[data-task-item]');
    if (items.length > 0) flipStateRef.current = Flip.getState(items);
  };

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    flipStateRef.current = null;
    if (!state || !listWrapRef.current || prefersReducedMotion()) return;
    const items = Array.from(listWrapRef.current.querySelectorAll<HTMLElement>('[data-task-item]'));
    if (items.length > 0) {
      Flip.from(state, {
        targets: items,
        duration: 0.34,
        ease: 'focusEase',
        simple: true,
        prune: true,
      });
    }
  }, [listOrderSig, sortMode, priorityFilter]);

  useLayoutEffect(() => {
    const prevIdx = prevTabIdxRef.current;
    prevTabIdxRef.current = tabIndex;
    if (prevIdx === tabIndex || !listWrapRef.current || prefersReducedMotion()) return;
    const dir = tabIndex > prevIdx ? 1 : -1;
    gsap.fromTo(
      listWrapRef.current,
      { x: dir * 16, autoAlpha: 0.65 },
      {
        x: 0,
        autoAlpha: 1,
        duration: 0.24,
        ease: 'focusEase',
        overwrite: 'auto',
        clearProps: 'transform,opacity,visibility',
      },
    );
  }, [tabIndex]);

  const tabCounts: Record<SmartList, number> = {
    all: counts.active,
    today: counts.today,
    scheduled: counts.scheduled,
    completed: counts.completed,
  };

  const handleAddSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onAdd(
      title,
      newPriority,
      newDueDate || (smartList === 'today' ? todayKey : undefined),
      newNotes || undefined
    );
    setNewTitle('');
    setNewNotes('');
    if (smartList !== 'today') setNewDueDate('');
    setComposerOpen(false);
  };

  const beginEdit = (task: Task): void => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditDueDate(task.dueDate ?? '');
    setEditNotes(task.notes ?? '');
  };

  const handleEditSubmit = (e: FormEvent<HTMLFormElement>, id: string): void => {
    e.preventDefault();
    const title = editTitle.trim();
    if (!title) return;
    onUpdate(id, {
      title,
      priority: editPriority,
      dueDate: editDueDate || undefined,
      notes: editNotes || undefined,
    });
    setEditingId(null);
  };

  const handleEditKeyDown = (e: KeyboardEvent<HTMLFormElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setEditingId(null);
    }
  };

  return (
    <section
      aria-label="Tasks workspace"
      className="flex-1 min-h-0 overflow-y-auto"
    >
      <div className="w-full max-w-[780px] mx-auto px-3 sm:px-6 py-4 sm:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-5">
        {/* Top Row: Back + Title + Primary Action */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to overview"
              className="emil-press touch-hit h-8 w-8 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft size={16} strokeWidth={1.85} aria-hidden="true" />
            </button>
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.025em] leading-none text-[var(--text-primary)]">
                Tasks
              </h1>
              <span className="font-mono-tabular text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                <AnimatedNumber value={visibleTasks.length} /> shown
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {counts.completed > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="emil-press touch-hit-h h-8 px-2 sm:px-2.5 rounded-[var(--radius-ctrl)] text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] whitespace-nowrap cursor-pointer"
              >
                Clear <span className="hidden sm:inline">Completed</span>
              </button>
            )}
            <button
              ref={newTaskBtnRef}
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              aria-expanded={composerOpen}
              className="emil-press touch-hit-h h-8 px-3 sm:px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center gap-1.5 shadow-[0_0_14px_rgba(59,130,246,0.38)] whitespace-nowrap cursor-pointer"
            >
              <Plus
                size={14}
                strokeWidth={2.2}
                aria-hidden="true"
                className="transition-transform duration-200 ease-[var(--ease-out)]"
                style={{ transform: composerOpen ? 'rotate(45deg)' : 'rotate(0deg)' }}
              />
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">New Task</span>
            </button>
          </div>
        </header>

        {/* Controls Bar: Smart Tab Bar + Priority Filter + Search + Sort */}
        <div className="flex flex-col gap-2.5">
          <div className="w-full sm:w-auto sm:self-start min-w-0">
            <SegmentedControl
              options={SMART_TABS.map((tab) => ({
                value: tab.id,
                label: tab.label,
                count: tabCounts[tab.id],
              }))}
              value={smartList}
              onChange={(next) => {
                setSmartList(next);
                if (next === 'today') setNewDueDate(todayKey);
              }}
              ariaLabel="Task lists"
              tight
              fullWidth
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Quiet Priority Filter */}
            <div role="group" aria-label="Filter by priority" className="inline-flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              {(['all', 'high', 'medium', 'low'] as const).map((p) => {
                const active = priorityFilter === p;
                const meta = p === 'all' ? null : PRIORITY_META[p];
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      captureFlip();
                      setPriorityFilter(p);
                    }}
                    className={`emil-press h-8 sm:h-7 px-2.5 rounded-[var(--radius-ctrl)] border text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[var(--border-hover)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    {meta && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                    )}
                    <span>{p === 'all' ? 'Any priority' : meta!.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="w-full sm:w-auto flex items-center gap-2 sm:ml-auto">
              <div className="relative flex-1 sm:flex-none sm:w-56">
                <Search
                  size={13}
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
                  placeholder="Search..."
                  aria-label="Search tasks"
                  className={`h-8 sm:h-7 w-full pl-7 ${
                    query.length > 0 ? 'pr-7' : 'pr-2.5'
                  } rounded-[var(--radius-ctrl)] border bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden transition-[border-color,box-shadow] duration-150 ${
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
                    <X size={11.5} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 h-8 sm:h-7 pl-2.5 pr-1.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11.5px] text-[var(--text-muted)] cursor-pointer hover:border-[var(--border-hover)] shrink-0">
                <ArrowUpDown size={12} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                <select
                  value={sortMode}
                  onChange={(e) => {
                    captureFlip();
                    setSortMode(e.target.value as SortMode);
                  }}
                  aria-label="Sort tasks"
                  className="bg-transparent pr-2 min-w-[78px] text-[12px] text-[var(--text-primary)] focus:outline-none cursor-pointer"
                >
                  <option value="priority">Priority</option>
                  <option value="due_date">Due date</option>
                  <option value="newest">Newest</option>
                  <option value="custom">Manual</option>
                </select>
              </label>
            </div>
          </div>
        </div>

        {/* Interruptible @starting-style Composer */}
        {composerOpen && (
          <form
            onSubmit={handleAddSubmit}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setComposerOpen(false);
              }
            }}
            className="emil-enter arch-card p-3.5 flex flex-col gap-2.5"
          >
            <input
              type="text"
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Task title..."
              aria-label="New task title"
              className="w-full text-[14px] font-medium bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Add notes (optional)"
              aria-label="New task notes"
              className="w-full text-[12.5px] bg-transparent text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="New task priority"
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)]"
                >
                  {(['high', 'medium', 'low'] as const).map((p) => {
                    const meta = PRIORITY_META[p];
                    const sel = newPriority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={sel}
                        onClick={() => setNewPriority(p)}
                        className="emil-press h-6 px-2 rounded-[calc(var(--radius-ctrl)-2px)] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: sel ? meta.soft : 'transparent',
                          color: sel ? meta.color : 'var(--text-secondary)',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.short}
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-1.5 h-7 px-2 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[11.5px] text-[var(--text-secondary)] cursor-pointer">
                  <CalendarIcon size={12} strokeWidth={1.7} className="text-[var(--text-muted)]" />
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    aria-label="Due date"
                    className="bg-transparent font-mono-tabular text-[11.5px] text-[var(--text-primary)] focus:outline-none"
                  />
                  {newDueDate && (
                    <button
                      type="button"
                      onClick={() => setNewDueDate('')}
                      aria-label="Clear due date"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  )}
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="emil-press h-7 px-2.5 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="emil-press h-7 px-3 rounded-[var(--radius-ctrl)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-[var(--accent-ink)] text-[12px] font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Task List */}
        {visibleTasks.length === 0 ? (
          <div className="arch-card py-14 px-4 flex flex-col items-center justify-center text-center gap-2">
            <p className="text-[13.5px] font-medium text-[var(--text-secondary)]">
              {smartList === 'completed' ? 'No completed tasks yet' : 'No matching tasks'}
            </p>
            {smartList !== 'completed' && (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="emil-press mt-1 h-7 px-3 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--border-hover)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13} strokeWidth={1.9} />
                <span>Add task</span>
              </button>
            )}
          </div>
        ) : (
          <ul ref={listWrapRef} className="arch-card divide-y divide-[var(--border-hairline)] overflow-hidden">
            {visibleTasks.map((task) => {
              const isPinned = !task.completed && pinnedTaskId === task.id;
              const meta = PRIORITY_META[task.priority];
              const isEditing = editingId === task.id;
              const due = task.dueDate ? formatDueText(task.dueDate, task.completed, now) : null;

              if (isEditing) {
                return (
                  <li key={task.id} className="p-3.5 bg-[var(--segment-track)]/70">
                    <form
                      onSubmit={(e) => handleEditSubmit(e, task.id)}
                      onKeyDown={handleEditKeyDown}
                      className="flex flex-col gap-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Edit task title"
                        className="w-full text-[13.5px] font-medium bg-transparent text-[var(--text-primary)] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Notes (optional)"
                        aria-label="Edit task notes"
                        className="w-full text-[12px] bg-transparent text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                      <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                            {(['high', 'medium', 'low'] as const).map((p) => {
                              const pm = PRIORITY_META[p];
                              const sel = editPriority === p;
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => setEditPriority(p)}
                                  className="emil-press h-6 px-2 rounded-[calc(var(--radius-ctrl)-2px)] text-[11px] font-medium cursor-pointer"
                                  style={{
                                    backgroundColor: sel ? pm.soft : 'transparent',
                                    color: sel ? pm.color : 'var(--text-secondary)',
                                  }}
                                >
                                  {pm.short}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            type="date"
                            value={editDueDate}
                            onChange={(e) => setEditDueDate(e.target.value)}
                            aria-label="Edit due date"
                            className="h-7 px-2 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono-tabular text-[11.5px] text-[var(--text-primary)] focus:outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="emil-press h-7 px-2.5 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="emil-press h-7 px-3 rounded-[var(--radius-ctrl)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </form>
                  </li>
                );
              }

              const isExpanded = expandedTaskId === task.id;
              const isDragging = draggedId === task.id;
              const isDragOver = dragOverId === task.id && draggedId !== task.id;

              return (
                <li
                  key={task.id}
                  data-task-item=""
                  draggable={Boolean(onReorder) && !isEditing}
                  onDragStart={(e) => {
                    if (!onReorder) return;
                    setDraggedId(task.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', task.id);
                  }}
                  onDragOver={(e) => {
                    if (!onReorder || !draggedId || draggedId === task.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverId !== task.id) setDragOverId(task.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === task.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    if (!onReorder) return;
                    e.preventDefault();
                    const sourceId = draggedId ?? e.dataTransfer.getData('text/plain');
                    setDraggedId(null);
                    setDragOverId(null);
                    if (!sourceId || sourceId === task.id) return;
                    captureFlip();
                    setSortMode('custom');
                    onReorder(sourceId, task.id);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`emil-row px-3.5 py-2.5 flex flex-col transition-[background-color,opacity,transform] duration-150 ${
                    isDragOver
                      ? 'bg-[var(--accent-soft)]/55 ring-1 ring-inset ring-[var(--accent)]'
                      : isPinned
                        ? 'klein-pinned-row'
                        : 'hover:bg-[var(--bg-elevated)]/45'
                  } ${isDragging ? 'opacity-50 scale-[0.985]' : ''}`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3">
                    {onReorder && (
                      <span
                        aria-hidden="true"
                        title="Drag to reorder"
                        className="hidden sm:inline-flex mt-[3px] items-center text-[var(--text-muted)]/55 hover:text-[var(--text-secondary)] cursor-grab active:cursor-grabbing shrink-0 -ml-1"
                      >
                        <GripVertical size={13.5} strokeWidth={1.8} />
                      </span>
                    )}

                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={task.completed}
                      aria-label={`Mark "${task.title}" ${task.completed ? 'incomplete' : 'complete'}`}
                      onClick={() => onToggle(task.id)}
                      className="toggle-squash-check emil-press mt-[1px] h-5 w-5 sm:h-[18px] sm:w-[18px] rounded-[4px] border shrink-0 inline-flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor: task.completed ? 'var(--emerald)' : 'transparent',
                        borderColor: task.completed ? 'var(--emerald)' : 'var(--border-hover)',
                        color: task.completed ? '#FFFFFF' : 'transparent',
                      }}
                    >
                      <Check size={11.5} strokeWidth={2.8} aria-hidden="true" />
                    </button>

                    <div
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                      onDoubleClick={() => beginEdit(task)}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full shrink-0 mt-[7px]"
                          style={{ backgroundColor: meta.color }}
                        />
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0 flex-1">
                          <span
                            className={`text-[13.5px] leading-snug break-words ${
                              task.completed
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)] font-medium'
                            }`}
                          >
                            {task.title}
                          </span>
                          {due && (
                            <span
                              className="font-mono-tabular text-[11px] font-medium shrink-0"
                              style={{ color: due.color }}
                            >
                              {due.label}
                            </span>
                          )}
                          {isPinned && (
                            <span className="text-[11px] font-medium text-[var(--accent)] shrink-0">
                              Focusing
                            </span>
                          )}
                        </div>
                      </div>
                      {task.notes && !isExpanded && (
                        <p className="mt-0.5 pl-3.5 text-[12px] text-[var(--text-muted)] truncate">
                          {task.notes}
                        </p>
                      )}
                    </div>

                    <div
                      className="emil-row-actions flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!task.completed && (
                        <button
                          type="button"
                          aria-pressed={isPinned}
                          aria-label={
                            isPinned ? `Unpin "${task.title}"` : `Pin "${task.title}" to timer`
                          }
                          title={isPinned ? 'Unpin from timer' : 'Pin to timer'}
                          onClick={() => onPin(isPinned ? null : task.id)}
                          className={`emil-press h-8 w-8 sm:h-7 sm:w-7 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center cursor-pointer ${
                            isPinned
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)]'
                          }`}
                        >
                          <Target size={13.5} strokeWidth={1.65} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Edit "${task.title}"`}
                        title="Edit"
                        onClick={() => beginEdit(task)}
                        className="emil-press h-8 w-8 sm:h-7 sm:w-7 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Pencil size={13} strokeWidth={1.6} />
                      </button>
                      <HoldToDeleteButton
                        label={task.title}
                        onDelete={() => onDelete(task.id)}
                      />
                    </div>
                  </div>

                  {/* Expanding card details drawer */}
                  <div className="expand-grid" data-open={isExpanded ? 'true' : 'false'}>
                    <div className="expand-grid-inner">
                      <div className="pt-2.5 mt-2 border-t border-[var(--border-hairline)]/60 pl-7 sm:pl-11 flex flex-col gap-2 text-[12px]">
                        {task.notes ? (
                          <p className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                            {task.notes}
                          </p>
                        ) : (
                          <p className="text-[var(--text-muted)] italic">No notes added.</p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold"
                              style={{ backgroundColor: meta.soft, color: meta.color }}
                            >
                              {meta.label} priority
                            </span>
                            {task.dueDate && (
                              <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                                Due {formatShortLocalDate(task.dueDate, now)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => beginEdit(task)}
                            className="emil-press h-6 px-2.5 rounded-full border border-[var(--border-hairline)] hover:border-[var(--border-hover)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Edit details
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

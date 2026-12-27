import {
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { burstFromElement } from '../lib/burst';
import { formatShortLocalDate, getLocalDateKey, parseLocalDate } from '../lib/date';
import { gsap, prefersReducedMotion } from '../lib/gsapSetup';
import { attachVelocityTilt, useMagneticRef } from '../lib/interactions';
import type { Goal, GoalStatus } from '../types';
import { SegmentedControl } from './SegmentedControl';

const PROGRESS_MILESTONES = [0, 25, 50, 100] as const;
type Milestone = (typeof PROGRESS_MILESTONES)[number];

const MILESTONE_THEME: Record<Milestone, { color: string; glow: string }> = {
  0: { color: '#3B82F6', glow: 'rgba(59, 130, 246, 0.55)' },
  25: { color: '#06B6D4', glow: 'rgba(6, 182, 212, 0.65)' },
  50: { color: '#F59E0B', glow: 'rgba(245, 158, 11, 0.68)' },
  100: { color: '#10B981', glow: 'rgba(16, 185, 129, 0.72)' },
};

const STATUS_TABS: ReadonlyArray<{ value: GoalStatus; label: string }> = [
  { value: 'active', label: 'Working On' },
  { value: 'up_next', label: 'Up Next' },
  { value: 'completed', label: 'Completed' },
];

const HOLD_DELETE_MS = 650;

function nearestMilestoneIndex(progress: number): number {
  let bestIdx = 0;
  let bestDiff = Math.abs(progress);
  for (let i = 0; i < PROGRESS_MILESTONES.length; i++) {
    const m = PROGRESS_MILESTONES[i]!;
    const diff = Math.abs(progress - m);
    if (diff <= bestDiff) {
      bestIdx = i;
      bestDiff = diff;
    }
  }
  return bestIdx;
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
      className="emil-press emil-hold-btn relative overflow-hidden h-8 w-8 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] border border-transparent hover:border-[var(--rose)]/35 text-[var(--text-muted)] hover:text-[var(--rose)] inline-flex items-center justify-center cursor-pointer select-none touch-none"
    >
      <span
        aria-hidden="true"
        className="emil-hold-fill pointer-events-none absolute inset-0 bg-[var(--rose)]/25"
      />
      <Trash2 size={12.5} strokeWidth={1.6} className="relative z-10" aria-hidden="true" />
    </button>
  );
}

export function GoalsCard(props: {
  goals: Goal[];
  onOpen?: () => void;
  onAdd: (g: { title: string; description?: string; status: GoalStatus; targetDate?: string }) => void;
  onUpdate: (id: string, g: { title: string; description?: string; targetDate?: string }) => void;
  onSetProgress: (id: string, progress: number) => void;
  onSetStatus: (id: string, status: GoalStatus) => void;
  onDelete: (id: string) => void;
}): JSX.Element {
  const { goals, onOpen, onAdd, onUpdate, onSetProgress, onSetStatus, onDelete } = props;
  const formId = useId();
  const [activeTab, setActiveTab] = useState<GoalStatus>('active');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  const [addTitle, setAddTitle] = useState('');
  const [addDescription, setAddDescription] = useState('');
  const [addTargetDate, setAddTargetDate] = useState('');
  const [addStatus, setAddStatus] = useState<'active' | 'up_next'>('active');
  const [addError, setAddError] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const barTrackRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const cardRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const addBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.24, maxPx: 5 });
  const prevTabIdxRef = useRef<number>(0);
  const barFillRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const barSheenRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    return attachVelocityTilt(card, { maxDeg: 1.5, perspective: 1200 });
  }, []);

  const counts: Record<GoalStatus, number> = {
    active: goals.filter((g) => g.status === 'active').length,
    up_next: goals.filter((g) => g.status === 'up_next').length,
    completed: goals.filter((g) => g.status === 'completed').length,
  };

  const activeTabIndex = STATUS_TABS.findIndex((t) => t.value === activeTab);

  useLayoutEffect(() => {
    const prevIdx = prevTabIdxRef.current;
    prevTabIdxRef.current = activeTabIndex;
    if (prevIdx === activeTabIndex || !listRef.current || prefersReducedMotion()) return;
    const dir = activeTabIndex > prevIdx ? 1 : -1;
    gsap.fromTo(
      listRef.current,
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
  }, [activeTabIndex]);

  const visibleGoals = goals.filter((g) => g.status === activeTab);

  function openAddComposer(statusOverride?: 'active' | 'up_next'): void {
    const defaultStatus: 'active' | 'up_next' =
      statusOverride ?? (activeTab === 'up_next' ? 'up_next' : 'active');
    setEditingId(null);
    setAddTitle('');
    setAddDescription('');
    setAddTargetDate('');
    setAddStatus(defaultStatus);
    setAddError(null);
    setIsAdding(true);
  }

  function closeAddComposer(): void {
    setIsAdding(false);
    setAddError(null);
  }

  function handleAddSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const trimmedTitle = addTitle.trim();
    if (!trimmedTitle) {
      setAddError('Title is required.');
      return;
    }
    const trimmedDate = addTargetDate.trim();
    if (trimmedDate && !parseLocalDate(trimmedDate)) {
      setAddError('Enter a valid target date.');
      return;
    }
    const trimmedDesc = addDescription.trim();
    onAdd({
      title: trimmedTitle,
      ...(trimmedDesc ? { description: trimmedDesc } : {}),
      status: addStatus,
      ...(trimmedDate ? { targetDate: trimmedDate } : {}),
    });
    setActiveTab(addStatus);
    setIsAdding(false);
    setAddError(null);
  }

  function beginEdit(goal: Goal): void {
    setIsAdding(false);
    setEditTitle(goal.title);
    setEditDescription(goal.description ?? '');
    setEditTargetDate(goal.targetDate ?? '');
    setEditError(null);
    setEditingId(goal.id);
  }

  function cancelEdit(): void {
    setEditingId(null);
    setEditError(null);
  }

  function handleEditSubmit(e: FormEvent<HTMLFormElement>, id: string): void {
    e.preventDefault();
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) {
      setEditError('Title is required.');
      return;
    }
    const trimmedDate = editTargetDate.trim();
    if (trimmedDate && !parseLocalDate(trimmedDate)) {
      setEditError('Enter a valid target date.');
      return;
    }
    const trimmedDesc = editDescription.trim();
    onUpdate(id, {
      title: trimmedTitle,
      ...(trimmedDesc ? { description: trimmedDesc } : { description: undefined }),
      ...(trimmedDate ? { targetDate: trimmedDate } : { targetDate: undefined }),
    });
    setEditingId(null);
    setEditError(null);
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLFormElement>, onCancel: () => void): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  }

  function handleProgressChange(goal: Goal, nextVal: Milestone, triggerEl?: HTMLElement): void {
    const prev = Math.min(100, Math.max(0, goal.progress));
    const theme = MILESTONE_THEME[nextVal];
    onSetProgress(goal.id, nextVal);

    if (prefersReducedMotion()) return;

    const fillEl = barFillRefs.current.get(goal.id);
    if (fillEl) {
      gsap.fromTo(
        fillEl,
        {
          scaleX: prev / 100,
          boxShadow: `0 0 18px 2px ${theme.glow}`,
        },
        {
          scaleX: nextVal / 100,
          boxShadow: nextVal > 0 ? `0 0 10px 0px ${theme.glow}` : '0 0 0px 0px transparent',
          duration: 0.48,
          ease: nextVal > prev ? 'back.out(1.25)' : 'power3.out',
          overwrite: 'auto',
        }
      );
    }

    const trackEl = barTrackRefs.current.get(goal.id);
    if (trackEl) {
      gsap.fromTo(
        trackEl,
        {
          scaleY: 1.5,
          boxShadow: nextVal > 0 ? `0 0 16px 1px ${theme.glow}` : '0 0 0px 0px transparent',
        },
        {
          scaleY: 1,
          boxShadow: nextVal > 0 ? `0 0 8px 0px ${theme.glow}` : '0 0 0px 0px transparent',
          duration: 0.44,
          ease: 'power2.out',
          overwrite: 'auto',
        }
      );
    }

    if (nextVal > 0) {
      const sheenEl = barSheenRefs.current.get(goal.id);
      if (sheenEl) {
        gsap.fromTo(
          sheenEl,
          { xPercent: -130, opacity: 0.95 },
          { xPercent: 250, opacity: 0, duration: 0.62, ease: 'power2.out', overwrite: 'auto' }
        );
      }
    }

    if (nextVal === 100 && goal.progress < 100 && triggerEl) {
      burstFromElement(triggerEl, {
        count: 14,
        colors: [theme.color, '#34D399', '#60A5FA'],
        velocityMin: 90,
        velocityMax: 220,
      });
    }
  }

  function handleCompleteGoal(goalId: string, btnEl: HTMLButtonElement): void {
    burstFromElement(btnEl, {
      count: 14,
      colors: ['#1D4ED8', '#34D399', '#60A5FA'],
      velocityMin: 95,
      velocityMax: 230,
    });
    onSetStatus(goalId, 'completed');
  }

  return (
    <section
      ref={cardRef}
      aria-label="Goals"
      className="@container relative arch-card flex flex-col flex-1 min-h-0 h-full overflow-hidden"
    >
      <header className="relative z-10 px-3 sm:px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap @[420px]:flex-nowrap items-center gap-x-2 gap-y-2 shrink-0">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="order-1 emil-press group/open inline-flex items-center gap-1 text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] hover:text-[var(--accent)] shrink-0 cursor-pointer"
          >
            <h2>Goals</h2>
            <ArrowUpRight
              size={14}
              strokeWidth={1.75}
              className="text-[var(--text-muted)] group-hover/open:text-[var(--accent)] group-hover/open:translate-x-[1px] group-hover/open:-translate-y-[1px] transition-[color,transform] duration-150"
              aria-hidden="true"
            />
          </button>
        ) : (
          <h2 className="order-1 text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] shrink-0">
            Goals
          </h2>
        )}

        <div className="order-3 w-full @[420px]:order-2 @[420px]:w-auto @[420px]:flex-1 @[420px]:flex @[420px]:justify-end min-w-0 overflow-x-auto no-scrollbar">
          <SegmentedControl
            options={STATUS_TABS.map((tab) => ({
              value: tab.value,
              label: tab.label,
              count: counts[tab.value],
            }))}
            value={activeTab}
            onChange={setActiveTab}
            ariaLabel="Goal status"
            tight
            fullWidth
          />
        </div>

        <button
          ref={addBtnRef}
          type="button"
          aria-expanded={isAdding}
          onClick={() => (isAdding ? closeAddComposer() : openAddComposer())}
          className="order-2 ml-auto @[420px]:order-3 @[420px]:ml-0 emil-press touch-hit-h h-7 px-2.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-hover)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus
            size={13}
            strokeWidth={1.75}
            className="transition-transform duration-200 ease-[var(--ease-out)]"
            style={{ transform: isAdding ? 'rotate(45deg)' : 'rotate(0deg)' }}
          />
          <span>Add</span>
        </button>
      </header>

      {isAdding && (
        <form
          onSubmit={handleAddSubmit}
          onKeyDown={(e) => handleComposerKeyDown(e, closeAddComposer)}
          className="emil-enter px-3.5 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--segment-track)] space-y-2 shrink-0"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${formId}-add-title`} className="sr-only">
                Goal title
              </label>
              <input
                id={`${formId}-add-title`}
                type="text"
                autoFocus
                value={addTitle}
                onChange={(e) => {
                  setAddTitle(e.target.value);
                  if (addError) setAddError(null);
                }}
                placeholder="Goal title"
                className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] transition-[border-color] duration-150"
              />
            </div>

            <div>
              <label htmlFor={`${formId}-add-desc`} className="sr-only">
                Description (optional)
              </label>
              <input
                id={`${formId}-add-desc`}
                type="text"
                value={addDescription}
                onChange={(e) => setAddDescription(e.target.value)}
                placeholder="Description (optional)"
                className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] transition-[border-color] duration-150"
              />
            </div>

            <div>
              <label htmlFor={`${formId}-add-date`} className="sr-only">
                Target date (optional)
              </label>
              <input
                id={`${formId}-add-date`}
                type="date"
                value={addTargetDate}
                onChange={(e) => {
                  setAddTargetDate(e.target.value);
                  if (addError) setAddError(null);
                }}
                className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] transition-[border-color] duration-150"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="radiogroup"
              aria-label="Initial goal status"
              className="inline-flex items-center p-0.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={addStatus === 'active'}
                onClick={() => setAddStatus('active')}
                className={`emil-press px-2 py-0.5 rounded-[calc(var(--radius-ctrl)-2px)] text-[11px] font-medium cursor-pointer ${
                  addStatus === 'active'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Working On
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={addStatus === 'up_next'}
                onClick={() => setAddStatus('up_next')}
                className={`emil-press px-2 py-0.5 rounded-[calc(var(--radius-ctrl)-2px)] text-[11px] font-medium cursor-pointer ${
                  addStatus === 'up_next'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Up Next
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={closeAddComposer}
                className="emil-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="emil-press px-3 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>

          {addError && (
            <p role="alert" className="text-[11.5px] text-[var(--rose)]">
              {addError}
            </p>
          )}
        </form>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {visibleGoals.length === 0 ? (
          <div className="h-full min-h-[120px] px-4 py-6 flex flex-col items-center justify-center text-center gap-2">
            {activeTab === 'active' && (
              <>
                <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                  No active goals
                </p>
                <button
                  type="button"
                  onClick={() => openAddComposer('active')}
                  className="emil-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-medium border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-hover)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} strokeWidth={1.75} />
                  <span>Add goal</span>
                </button>
              </>
            )}
            {activeTab === 'up_next' && (
              <>
                <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                  Nothing queued up next
                </p>
                <button
                  type="button"
                  onClick={() => openAddComposer('up_next')}
                  className="emil-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-medium border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-hover)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} strokeWidth={1.75} />
                  <span>Queue goal</span>
                </button>
              </>
            )}
            {activeTab === 'completed' && (
              <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                No completed goals yet
              </p>
            )}
          </div>
        ) : (
          <ul ref={listRef} className="flex flex-col divide-y divide-[var(--border-hairline)] rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] overflow-hidden">
            {visibleGoals.map((goal) => {
              if (editingId === goal.id) {
                return (
                  <li key={goal.id} className="bg-[var(--segment-track)]/75 p-3">
                    <form
                      onSubmit={(e) => handleEditSubmit(e, goal.id)}
                      onKeyDown={(e) => handleComposerKeyDown(e, cancelEdit)}
                      className="space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="sm:col-span-2">
                          <label htmlFor={`${formId}-edit-title`} className="sr-only">
                            Goal title
                          </label>
                          <input
                            id={`${formId}-edit-title`}
                            type="text"
                            autoFocus
                            value={editTitle}
                            onChange={(e) => {
                              setEditTitle(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            placeholder="Goal title"
                            className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)]"
                          />
                        </div>
                        <div>
                          <label htmlFor={`${formId}-edit-desc`} className="sr-only">
                            Description (optional)
                          </label>
                          <input
                            id={`${formId}-edit-desc`}
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            placeholder="Description (optional)"
                            className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)]"
                          />
                        </div>
                        <div>
                          <label htmlFor={`${formId}-edit-date`} className="sr-only">
                            Target date (optional)
                          </label>
                          <input
                            id={`${formId}-edit-date`}
                            type="date"
                            value={editTargetDate}
                            onChange={(e) => {
                              setEditTargetDate(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)]"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="emil-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="emil-press px-3 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                      {editError && (
                        <p role="alert" className="text-[11.5px] text-[var(--rose)]">
                          {editError}
                        </p>
                      )}
                    </form>
                  </li>
                );
              }

              if (goal.status === 'active') {
                const clamped = Math.min(100, Math.max(0, goal.progress));
                const activeIdx = nearestMilestoneIndex(clamped);
                const activeMilestone = PROGRESS_MILESTONES[activeIdx]!;
                const theme = MILESTONE_THEME[activeMilestone];
                const mLeft = (activeIdx / PROGRESS_MILESTONES.length) * 100;
                const mRight = 100 - ((activeIdx + 1) / PROGRESS_MILESTONES.length) * 100;

                const isExpanded = expandedGoalId === goal.id;

                return (
                  <li
                    key={goal.id}
                    className="emil-row px-3.5 py-3 space-y-2.5 hover:bg-[var(--bg-elevated)]/40 transition-[background-color] duration-150"
                  >
                    <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-x-2 gap-y-1.5">
                      <div
                        className="w-full sm:w-auto min-w-0 sm:flex-1 cursor-pointer"
                        onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] leading-snug sm:truncate">
                            {goal.title}
                          </span>
                          {goal.targetDate && (
                            <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                              <Calendar size={10} strokeWidth={1.6} aria-hidden="true" />
                              {formatShortLocalDate(goal.targetDate)}
                            </span>
                          )}
                        </div>
                        {goal.description && !isExpanded && (
                          <p className="text-[11.5px] text-[var(--text-muted)] line-clamp-2 sm:truncate mt-0.5">
                            {goal.description}
                          </p>
                        )}
                        <div className="expand-grid" data-open={isExpanded ? 'true' : 'false'}>
                          <div className="expand-grid-inner">
                            <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed pt-1">
                              {goal.description || 'No description added yet.'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="w-full sm:w-auto flex items-center justify-end gap-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Complete "${goal.title}"`}
                          title="Mark complete"
                          onClick={(e) => handleCompleteGoal(goal.id, e.currentTarget)}
                          className="emil-press h-8 w-8 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--emerald)] hover:bg-[var(--emerald-soft)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <CheckCircle2 size={14} strokeWidth={1.6} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move "${goal.title}" to Up Next`}
                          title="Move to Up Next"
                          onClick={() => onSetStatus(goal.id, 'up_next')}
                          className="emil-press emil-row-actions h-8 w-8 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Clock size={13} strokeWidth={1.55} />
                        </button>
                        <div className="emil-row-actions flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Edit "${goal.title}"`}
                            title="Edit goal"
                            onClick={() => beginEdit(goal)}
                            className="emil-press h-8 w-8 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Pencil size={12.5} strokeWidth={1.55} />
                          </button>
                          <HoldToDeleteButton
                            label={goal.title}
                            onDelete={() => onDelete(goal.id)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* GSAP glowing scaleX progress bar + rounded clip-path milestone selector */}
                    <div className="flex flex-col gap-2.5 pt-0.5">
                      <div
                        ref={(el) => {
                          if (el) barTrackRefs.current.set(goal.id, el);
                          else barTrackRefs.current.delete(goal.id);
                        }}
                        aria-hidden="true"
                        className="relative h-1.5 w-full rounded-full bg-[var(--border-hairline)] overflow-hidden"
                        style={{
                          boxShadow: clamped > 0 ? `0 0 8px 0px ${theme.glow}` : 'none',
                        }}
                      >
                        <div
                          ref={(el) => {
                            if (el) barFillRefs.current.set(goal.id, el);
                            else barFillRefs.current.delete(goal.id);
                          }}
                          className="relative h-full w-full origin-left rounded-full overflow-hidden"
                          style={{
                            transform: `scaleX(${clamped / 100})`,
                            backgroundColor: theme.color,
                            transition: 'background-color 220ms ease',
                          }}
                        >
                          <span
                            ref={(el) => {
                              if (el) barSheenRefs.current.set(goal.id, el);
                              else barSheenRefs.current.delete(goal.id);
                            }}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-0 bg-gradient-to-r from-transparent via-white/85 to-transparent"
                          />
                        </div>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label={`Progress for ${goal.title}`}
                        className="relative grid grid-cols-4 p-1 rounded-full border border-[var(--border-hairline)]/90 bg-[var(--segment-track)] select-none"
                      >
                        {PROGRESS_MILESTONES.map((step, i) => (
                          <button
                            key={step}
                            type="button"
                            role="radio"
                            aria-checked={activeIdx === i}
                            onClick={(e) => handleProgressChange(goal, step, e.currentTarget)}
                            className="emil-press h-8 sm:h-7 rounded-full font-mono-tabular text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {step}%
                          </button>
                        ))}

                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-1 grid grid-cols-4 rounded-full"
                          style={{
                            backgroundColor: theme.color,
                            boxShadow: `0 0 12px 0px ${theme.glow}`,
                            clipPath: `inset(0 ${mRight}% 0 ${mLeft}% round 999px)`,
                            transition:
                              'clip-path 240ms cubic-bezier(0.23, 1, 0.32, 1), background-color 220ms ease, box-shadow 220ms ease',
                          }}
                        >
                          {PROGRESS_MILESTONES.map((step) => (
                            <div
                              key={step}
                              className="h-8 sm:h-7 rounded-full font-mono-tabular text-[11px] font-semibold text-white inline-flex items-center justify-center"
                            >
                              {step}%
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              }

              if (goal.status === 'up_next') {
                return (
                  <li
                    key={goal.id}
                    className="emil-row px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-elevated)]/40 transition-[background-color] duration-150"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                          {goal.title}
                        </span>
                        {goal.targetDate && (
                          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                            {formatShortLocalDate(goal.targetDate)}
                          </span>
                        )}
                      </div>
                      {goal.description && (
                        <p className="text-[11.5px] text-[var(--text-muted)] truncate mt-0.5">
                          {goal.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetStatus(goal.id, 'active')}
                        className="emil-press h-7 px-2.5 rounded-[var(--radius-ctrl)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play size={11} strokeWidth={2} />
                        <span>Start</span>
                      </button>

                      <div className="emil-row-actions flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={`Edit "${goal.title}"`}
                          onClick={() => beginEdit(goal)}
                          className="emil-press h-8 w-8 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil size={12.5} strokeWidth={1.55} />
                        </button>
                        <HoldToDeleteButton
                          label={goal.title}
                          onDelete={() => onDelete(goal.id)}
                        />
                      </div>
                    </div>
                  </li>
                );
              }

              const completedDateLabel =
                goal.completedAt !== undefined
                  ? `Completed ${formatShortLocalDate(getLocalDateKey(new Date(goal.completedAt)))}`
                  : 'Completed';

              return (
                <li
                  key={goal.id}
                  className="emil-row px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-elevated)]/40 transition-[background-color] duration-150"
                >
                  <div className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-[var(--text-secondary)] truncate">
                      {goal.title}
                    </span>
                    <span className="block text-[11px] font-mono-tabular text-[var(--text-muted)] mt-0.5">
                      {completedDateLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSetStatus(goal.id, 'active')}
                      aria-label={`Reopen "${goal.title}"`}
                      className="emil-press h-7 px-2 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={11} strokeWidth={1.75} />
                      <span>Reopen</span>
                    </button>

                    <div className="emil-row-actions">
                      <HoldToDeleteButton
                        label={goal.title}
                        onDelete={() => onDelete(goal.id)}
                      />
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

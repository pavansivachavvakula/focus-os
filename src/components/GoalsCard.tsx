import {
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  useId,
  useRef,
  useState,
} from 'react';
import {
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
import { gsap, prefersReducedMotion, useGSAP } from '../lib/gsapSetup';
import type { Goal, GoalStatus } from '../types';
import { SegmentedControl } from './SegmentedControl';

const PROGRESS_MILESTONES = [0, 25, 50, 100] as const;
type Milestone = (typeof PROGRESS_MILESTONES)[number];

function nearestMilestone(progress: number): Milestone {
  let best: Milestone = 0;
  let bestDiff = Math.abs(progress);
  for (const m of PROGRESS_MILESTONES) {
    const diff = Math.abs(progress - m);
    if (diff <= bestDiff) {
      best = m;
      bestDiff = diff;
    }
  }
  return best;
}

export function GoalsCard(props: {
  goals: Goal[];
  onAdd: (g: { title: string; description?: string; status: GoalStatus; targetDate?: string }) => void;
  onUpdate: (id: string, g: { title: string; description?: string; targetDate?: string }) => void;
  onSetProgress: (id: string, progress: number) => void;
  onSetStatus: (id: string, status: GoalStatus) => void;
  onDelete: (id: string) => void;
}): JSX.Element {
  const { goals, onAdd, onUpdate, onSetProgress, onSetStatus, onDelete } = props;
  const formId = useId();
  const [activeTab, setActiveTab] = useState<GoalStatus>('active');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [addTitle, setAddTitle] = useState('');
  const [addDescription, setAddDescription] = useState('');
  const [addTargetDate, setAddTargetDate] = useState('');
  const [addStatus, setAddStatus] = useState<'active' | 'up_next'>('active');
  const [addError, setAddError] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const addFormRef = useRef<HTMLFormElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const barTrackRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const barFillRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const barSheenRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  const counts: Record<GoalStatus, number> = {
    active: goals.filter((g) => g.status === 'active').length,
    up_next: goals.filter((g) => g.status === 'up_next').length,
    completed: goals.filter((g) => g.status === 'completed').length,
  };

  const tabOptions = [
    { value: 'active' as const, label: 'Working On', count: counts.active },
    { value: 'up_next' as const, label: 'Up Next', count: counts.up_next },
    { value: 'completed' as const, label: 'Completed', count: counts.completed },
  ];

  const visibleGoals = goals.filter((g) => g.status === activeTab);
  const listSignature = visibleGoals.map((g) => g.id).join('|');

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-goal-row]', {
          y: 8,
          autoAlpha: 0,
          duration: 0.3,
          stagger: 0.04,
          ease: 'focusEase',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { dependencies: [activeTab, listSignature], scope: listRef }
  );

  useGSAP(
    () => {
      if (!isAdding || !addFormRef.current || prefersReducedMotion()) return;
      gsap.fromTo(
        addFormRef.current,
        { y: -8, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.24, ease: 'focusEase', clearProps: 'transform,opacity,visibility' }
      );
    },
    { dependencies: [isAdding] }
  );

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
    onSetProgress(goal.id, nextVal);
    if (prefersReducedMotion()) return;

    const fillEl = barFillRefs.current.get(goal.id);
    if (fillEl) {
      gsap.fromTo(
        fillEl,
        { width: `${prev}%` },
        {
          width: `${nextVal}%`,
          duration: 0.45,
          ease: nextVal > prev ? 'back.out(1.35)' : 'power3.out',
          overwrite: 'auto',
        }
      );
    }

    const trackEl = barTrackRefs.current.get(goal.id);
    if (trackEl) {
      gsap.fromTo(
        trackEl,
        { scaleY: 1.55 },
        { scaleY: 1, duration: 0.32, ease: 'power2.out', overwrite: 'auto' }
      );
    }

    if (nextVal > 0) {
      const sheenEl = barSheenRefs.current.get(goal.id);
      if (sheenEl) {
        gsap.fromTo(
          sheenEl,
          { xPercent: -120, opacity: 0.85 },
          { xPercent: 240, opacity: 0, duration: 0.55, ease: 'power2.out', overwrite: 'auto' }
        );
      }
    }

    if (triggerEl) {
      gsap.fromTo(
        triggerEl,
        { scale: 0.88 },
        { scale: 1, duration: 0.26, ease: 'back.out(2.2)', overwrite: 'auto' }
      );
      if (nextVal === 100 && goal.progress < 100) {
        burstFromElement(triggerEl, {
          count: 16,
          colors: ['#1D4ED8', '#34D399', '#60A5FA'],
          velocityMin: 95,
          velocityMax: 230,
        });
      }
    }
  }

  function handleCompleteGoal(goalId: string, btnEl: HTMLButtonElement): void {
    burstFromElement(btnEl, {
      count: 16,
      colors: ['#1D4ED8', '#34D399', '#60A5FA'],
      velocityMin: 100,
      velocityMax: 240,
    });
    onSetStatus(goalId, 'completed');
  }

  return (
    <section
      aria-label="Goals"
      className="arch-card flex flex-col flex-1 min-h-0 h-full overflow-hidden"
    >
      <header className="px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Goals
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          <SegmentedControl
            options={tabOptions}
            value={activeTab}
            onChange={setActiveTab}
            ariaLabel="Goal status"
          />

          <button
            type="button"
            aria-expanded={isAdding}
            onClick={() => (isAdding ? closeAddComposer() : openAddComposer())}
            className="btn-press h-7 px-2 rounded-[var(--radius-ctrl)] text-[12px] font-medium inline-flex items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-hover)] cursor-pointer"
          >
            <Plus size={13} strokeWidth={1.75} />
            <span>Add</span>
          </button>
        </div>
      </header>

      {isAdding && (
        <form
          ref={addFormRef}
          onSubmit={handleAddSubmit}
          onKeyDown={(e) => handleComposerKeyDown(e, closeAddComposer)}
          className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--segment-track)] space-y-2 shrink-0"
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
                className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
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
                className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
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
                className="w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)]"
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
                className={`btn-press px-2 py-0.5 rounded-[calc(var(--radius-ctrl)-2px)] text-[11px] font-medium cursor-pointer ${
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
                className={`btn-press px-2 py-0.5 rounded-[calc(var(--radius-ctrl)-2px)] text-[11px] font-medium cursor-pointer ${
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
                className="btn-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-press px-3 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] cursor-pointer"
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
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                  No active goals
                </p>
                <button
                  type="button"
                  onClick={() => openAddComposer('active')}
                  className="btn-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-medium border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-hover)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} strokeWidth={1.75} />
                  <span>Add goal</span>
                </button>
              </>
            )}
            {activeTab === 'up_next' && (
              <>
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Nothing queued up next
                </p>
                <button
                  type="button"
                  onClick={() => openAddComposer('up_next')}
                  className="btn-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-medium border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-hover)] inline-flex items-center gap-1 cursor-pointer"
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
          <ul ref={listRef} className="flex flex-col gap-2">
            {visibleGoals.map((goal) => {
              if (editingId === goal.id) {
                return (
                  <li
                    key={goal.id}
                    className="rounded-[var(--radius-ctrl)] border border-[var(--border-hover)] bg-[var(--segment-track)] p-2.5"
                  >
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
                          className="btn-press px-2.5 py-1 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn-press px-3 py-1 rounded-[var(--radius-ctrl)] text-[12px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] cursor-pointer"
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
                return (
                  <li
                    key={goal.id}
                    data-goal-row=""
                    className="group rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 p-3 space-y-2 hover:bg-[var(--bg-elevated)]/65 transition-[background-color] duration-150"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                            {goal.title}
                          </span>
                          {goal.targetDate && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--slate-soft)] text-[10.5px] font-mono-tabular text-[var(--text-secondary)] shrink-0">
                              <Calendar size={10} strokeWidth={1.5} />
                              {formatShortLocalDate(goal.targetDate)}
                            </span>
                          )}
                        </div>
                        {goal.description && (
                          <p className="text-[11.5px] text-[var(--text-secondary)] truncate mt-0.5">
                            {goal.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Complete "${goal.title}"`}
                          title="Mark complete"
                          onClick={(e) => handleCompleteGoal(goal.id, e.currentTarget)}
                          className="btn-press h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--emerald)] hover:bg-[var(--emerald-soft)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <CheckCircle2 size={14} strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move "${goal.title}" to Up Next`}
                          title="Move to Up Next"
                          onClick={() => onSetStatus(goal.id, 'up_next')}
                          className="btn-press h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Clock size={13} strokeWidth={1.5} />
                        </button>
                        <div className="row-actions flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Edit "${goal.title}"`}
                            title="Edit goal"
                            onClick={() => beginEdit(goal)}
                            className="btn-press h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Pencil size={12.5} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete "${goal.title}"`}
                            title="Delete goal"
                            onClick={() => onDelete(goal.id)}
                            className="btn-press h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 size={13} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Progress track + discrete 0/25/50/100 milestones */}
                    <div className="flex flex-col gap-2 pt-0.5">
                      <div
                        ref={(el) => {
                          if (el) barTrackRefs.current.set(goal.id, el);
                          else barTrackRefs.current.delete(goal.id);
                        }}
                        aria-hidden="true"
                        className="relative h-1.5 w-full rounded-[var(--radius-ctrl)] bg-[var(--border-hairline)] overflow-hidden"
                      >
                        <div
                          ref={(el) => {
                            if (el) barFillRefs.current.set(goal.id, el);
                            else barFillRefs.current.delete(goal.id);
                          }}
                          className="relative h-full rounded-[var(--radius-ctrl)] overflow-hidden transition-[background-color] duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, goal.progress))}%`,
                            backgroundColor:
                              goal.progress >= 100 ? 'var(--emerald)' : 'var(--accent)',
                          }}
                        >
                          <span
                            ref={(el) => {
                              if (el) barSheenRefs.current.set(goal.id, el);
                              else barSheenRefs.current.delete(goal.id);
                            }}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-0 bg-gradient-to-r from-transparent via-white/75 to-transparent"
                          />
                        </div>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label={`Progress for ${goal.title}`}
                        className="grid grid-cols-4 gap-1"
                      >
                        {PROGRESS_MILESTONES.map((step) => {
                          const active = nearestMilestone(goal.progress) === step;
                          const isDone = step === 100;
                          return (
                            <button
                              key={step}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={(e) => handleProgressChange(goal, step, e.currentTarget)}
                              className={`btn-press h-7 rounded-[var(--radius-ctrl)] border font-mono-tabular text-[11px] font-semibold cursor-pointer transition-[background-color,border-color,color,transform] duration-150 ${
                                active
                                  ? isDone
                                    ? 'bg-[var(--emerald)] border-[var(--emerald)] text-white'
                                    : 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {step}%
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </li>
                );
              }

              if (goal.status === 'up_next') {
                return (
                  <li
                    key={goal.id}
                    data-goal-row=""
                    className="group rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-elevated)]/65 transition-[background-color] duration-150"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                          {goal.title}
                        </span>
                        {goal.targetDate && (
                          <span className="font-mono-tabular text-[10.5px] text-[var(--text-muted)] shrink-0">
                            {formatShortLocalDate(goal.targetDate)}
                          </span>
                        )}
                      </div>
                      {goal.description && (
                        <p className="text-[11.5px] text-[var(--text-secondary)] truncate mt-0.5">
                          {goal.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetStatus(goal.id, 'active')}
                        className="btn-press h-7 px-2.5 rounded-[var(--radius-ctrl)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play size={11} strokeWidth={2} />
                        <span>Start</span>
                      </button>

                      <div className="row-actions flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={`Edit "${goal.title}"`}
                          onClick={() => beginEdit(goal)}
                          className="btn-press h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil size={12.5} strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete "${goal.title}"`}
                          onClick={() => onDelete(goal.id)}
                          className="btn-press h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 size={13} strokeWidth={1.5} />
                        </button>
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
                  data-goal-row=""
                  className="group rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-elevated)]/65 transition-[background-color] duration-150"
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
                      className="btn-press h-7 px-2 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={11} strokeWidth={1.75} />
                      <span>Reopen</span>
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete "${goal.title}"`}
                      onClick={() => onDelete(goal.id)}
                      className="btn-press row-actions h-6 w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={13} strokeWidth={1.5} />
                    </button>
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

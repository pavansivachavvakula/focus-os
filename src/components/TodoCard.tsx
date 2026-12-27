import {
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { ArrowUpRight, Check, GripVertical, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { burstFromElement } from '../lib/burst';
import { Flip, gsap, prefersReducedMotion } from '../lib/gsapSetup';
import { attachVelocityTilt } from '../lib/interactions';
import type { Priority, Task } from '../types';
import { SegmentedControl } from './SegmentedControl';

type TaskFilter = 'active' | 'completed' | 'all';

const PRIORITY_GROUPS: ReadonlyArray<{
  value: Priority;
  shortLabel: string;
  sectionLabel: string;
  ariaLabel: string;
  dotColor: string;
  selectedBg: string;
  selectedBorder: string;
  textColor: string;
}> = [
  {
    value: 'high',
    shortLabel: 'High',
    sectionLabel: 'High',
    ariaLabel: 'High priority',
    dotColor: 'var(--rose)',
    selectedBg: 'var(--rose-soft)',
    selectedBorder: 'var(--rose)',
    textColor: 'var(--rose)',
  },
  {
    value: 'medium',
    shortLabel: 'Med',
    sectionLabel: 'Medium',
    ariaLabel: 'Medium priority',
    dotColor: 'var(--amber)',
    selectedBg: 'var(--amber-soft)',
    selectedBorder: 'var(--amber)',
    textColor: 'var(--amber)',
  },
  {
    value: 'low',
    shortLabel: 'Low',
    sectionLabel: 'Low',
    ariaLabel: 'Low priority',
    dotColor: 'var(--emerald)',
    selectedBg: 'var(--emerald-soft)',
    selectedBorder: 'var(--emerald)',
    textColor: 'var(--emerald)',
  },
];

const NEXT_PRIORITY: Record<Priority, Priority> = {
  high: 'medium',
  medium: 'low',
  low: 'high',
};

const PRIORITY_META: Record<Priority, (typeof PRIORITY_GROUPS)[number]> = {
  high: PRIORITY_GROUPS[0]!,
  medium: PRIORITY_GROUPS[1]!,
  low: PRIORITY_GROUPS[2]!,
};

export function TodoCard(props: {
  tasks: Task[];
  pinnedTaskId: string | null;
  onOpen?: () => void;
  onAdd: (title: string, priority: Priority) => void;
  onToggle: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onUpdatePriority: (id: string, priority: Priority) => void;
  onReorder?: (sourceId: string, targetId: string, targetPriority?: Priority) => void;
  onDelete: (id: string) => void;
  onClearCompleted: () => void;
  onPin: (id: string | null) => void;
}): JSX.Element {
  const {
    tasks,
    pinnedTaskId,
    onOpen,
    onAdd,
    onToggle,
    onUpdateTitle,
    onUpdatePriority,
    onReorder,
    onDelete,
    onClearCompleted,
    onPin,
  } = props;
  const [filter, setFilter] = useState<TaskFilter>('active');
  const [newTitle, setNewTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const cancelEditRef = useRef(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const priorityRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const prevLayoutSigRef = useRef<string>('');

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    return attachVelocityTilt(card, { maxDeg: 1.5, perspective: 1200 });
  }, []);

  useEffect(() => {
    if (editingId !== null) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingId]);

  const activeCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.length - activeCount;

  const filterOptions = [
    { value: 'active' as const, label: 'Active', count: activeCount },
    { value: 'completed' as const, label: 'Completed', count: completedCount },
    { value: 'all' as const, label: 'All', count: tasks.length },
  ];

  const visibleTasks = tasks.filter((task) => {
    if (filter === 'active') return !task.completed;
    if (filter === 'completed') return task.completed;
    return true;
  });

  const nonEmptyGroups = PRIORITY_GROUPS.map((group) => ({
    ...group,
    items: visibleTasks.filter((t) => t.priority === group.value),
  })).filter((group) => group.items.length > 0);

  const layoutSignature = nonEmptyGroups
    .map((g) => `${g.value}:${g.items.map((t) => t.id).join(',')}`)
    .join('|');

  function captureFlip(): void {
    if (prefersReducedMotion() || !listContainerRef.current) return;
    const rows = listContainerRef.current.querySelectorAll('[data-task-row]');
    if (rows.length > 0) {
      flipStateRef.current = Flip.getState(rows);
    }
  }

  useLayoutEffect(() => {
    const prevSig = prevLayoutSigRef.current;
    prevLayoutSigRef.current = layoutSignature;

    const state = flipStateRef.current;
    flipStateRef.current = null;
    if (prefersReducedMotion() || !listContainerRef.current) return;

    const rows = Array.from(
      listContainerRef.current.querySelectorAll<HTMLElement>('[data-task-row]')
    );

    if (state && rows.length > 0) {
      Flip.from(state, {
        targets: rows,
        duration: 0.34,
        ease: 'focusEase',
        simple: true,
        prune: true,
        onEnter: (elements) =>
          gsap.fromTo(
            elements,
            { autoAlpha: 0, y: 8 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.28,
              stagger: 0.03,
              ease: 'focusEase',
              clearProps: 'transform,opacity,visibility',
            }
          ),
      });
    } else if (prevSig && prevSig !== layoutSignature && rows.length > 0) {
      gsap.fromTo(
        rows,
        { autoAlpha: 0, y: 6 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.28,
          stagger: 0.025,
          ease: 'focusEase',
          clearProps: 'transform,opacity,visibility',
        }
      );
    }
  }, [layoutSignature, filter]);

  function handleFilterChange(next: TaskFilter): void {
    captureFlip();
    setFilter(next);
  }

  function handleAddSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    captureFlip();
    onAdd(trimmed, priority);
    setNewTitle('');
  }

  function handleSelectPriority(value: Priority, index: number): void {
    setPriority(value);
    const btn = priorityRefs.current[index];
    if (btn && !prefersReducedMotion()) {
      gsap.fromTo(
        btn,
        { scale: 0.9 },
        { scale: 1, duration: 0.26, ease: 'back.out(2.2)', overwrite: 'auto' }
      );
    }
  }

  function handlePriorityKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number): void {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (index + delta + PRIORITY_GROUPS.length) % PRIORITY_GROUPS.length;
    const next = PRIORITY_GROUPS[nextIndex];
    if (next) {
      handleSelectPriority(next.value, nextIndex);
      priorityRefs.current[nextIndex]?.focus();
    }
  }

  function handleCyclePriority(task: Task): void {
    captureFlip();
    onUpdatePriority(task.id, NEXT_PRIORITY[task.priority]);
  }

  function handleToggleWithBurst(task: Task, el: HTMLButtonElement): void {
    if (!task.completed) {
      burstFromElement(el, {
        count: 11,
        colors: ['#1D4ED8', '#34D399', '#60A5FA'],
        velocityMin: 75,
        velocityMax: 185,
      });
    }
    captureFlip();
    onToggle(task.id);
  }

  function handleDeleteWithFlip(id: string): void {
    captureFlip();
    onDelete(id);
  }

  function beginEdit(task: Task): void {
    cancelEditRef.current = false;
    setEditingId(task.id);
    setEditingValue(task.title);
  }

  function commitEdit(task: Task): void {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      setEditingId(null);
      return;
    }
    cancelEditRef.current = true;
    const trimmed = editingValue.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdateTitle(task.id, trimmed);
    }
    setEditingId(null);
  }

  function handleEditKeyDown(e: KeyboardEvent<HTMLInputElement>, task: Task): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit(task);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEditRef.current = true;
      setEditingId(null);
    }
  }

  return (
    <section
      ref={cardRef}
      aria-label="Tasks"
      className="@container relative arch-card flex flex-col flex-1 min-h-0 h-full overflow-hidden"
    >
      <header className="relative z-10 px-3 sm:px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center gap-x-3 gap-y-2 shrink-0">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="order-1 group/open inline-flex items-center gap-1 text-[14px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-[color] duration-150 cursor-pointer shrink-0"
          >
            <h2>Tasks</h2>
            <ArrowUpRight
              size={14}
              strokeWidth={1.75}
              className="text-[var(--text-muted)] group-hover/open:text-[var(--accent)] group-hover/open:translate-x-[1px] group-hover/open:-translate-y-[1px] transition-[color,transform] duration-150"
              aria-hidden="true"
            />
          </button>
        ) : (
          <h2 className="order-1 text-[14px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] shrink-0">
            Tasks
          </h2>
        )}

        <div className="order-3 w-full @[360px]:order-2 @[360px]:w-auto min-w-0 overflow-x-auto no-scrollbar">
          <SegmentedControl
            options={filterOptions}
            value={filter}
            onChange={handleFilterChange}
            ariaLabel="Filter tasks"
            compact
            fullWidth
          />
        </div>

        {completedCount > 0 && (
          <button
            type="button"
            onClick={() => {
              captureFlip();
              onClearCompleted();
            }}
            className="order-2 ml-auto @[360px]:order-3 btn-press touch-hit-h px-2 py-1 rounded-[var(--radius-ctrl)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-transparent hover:border-[var(--border-hairline)] transition-[background-color,border-color,color,transform] duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clear Completed
          </button>
        )}
      </header>

      <form
        onSubmit={handleAddSubmit}
        className="px-3 @[440px]:px-4 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap @[440px]:flex-nowrap items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add a task..."
          aria-label="New task title"
          className="w-full @[440px]:w-auto @[440px]:flex-1 min-w-[120px] h-9 @[440px]:h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] transition-[border-color] duration-150"
        />

        <div
          role="radiogroup"
          aria-label="Task priority"
          className="inline-flex items-center gap-0.5 p-0.5 h-9 @[440px]:h-8 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--segment-track)] shrink-0"
        >
          {PRIORITY_GROUPS.map((opt, index) => {
            const selected = priority === opt.value;
            return (
              <button
                key={opt.value}
                ref={(el) => {
                  priorityRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                tabIndex={selected ? 0 : -1}
                aria-checked={selected}
                aria-label={opt.ariaLabel}
                title={opt.ariaLabel}
                onClick={() => handleSelectPriority(opt.value, index)}
                onKeyDown={(e) => handlePriorityKeyDown(e, index)}
                className="btn-press h-6 px-1.5 @[440px]:px-2 rounded-[calc(var(--radius-ctrl)-2px)] inline-flex items-center gap-1.5 border text-[11px] font-medium whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: selected ? opt.selectedBg : 'transparent',
                  borderColor: selected ? opt.selectedBorder : 'transparent',
                  color: selected ? opt.textColor : 'var(--text-muted)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: opt.dotColor,
                    opacity: selected ? 1 : 0.6,
                  }}
                />
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <button
          type="submit"
          aria-label="Add task"
          className="btn-press h-9 w-9 @[440px]:h-8 @[440px]:w-8 ml-auto @[440px]:ml-0 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] shrink-0 transition-[background-color,transform] duration-150 cursor-pointer"
        >
          <Plus size={16} strokeWidth={2} />
        </button>
      </form>

      <div ref={listContainerRef} className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-2.5">
        {visibleTasks.length === 0 ? (
          <div className="h-full min-h-[140px] px-4 py-8 flex flex-col items-center justify-center text-center gap-1.5">
            {filter === 'active' && tasks.length === 0 && (
              <>
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">No tasks yet</p>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Add your first task above to get started.
                </p>
              </>
            )}
            {filter === 'active' && tasks.length > 0 && (
              <>
                <span className="h-8 w-8 rounded-[var(--radius-ctrl)] bg-[var(--emerald-soft)] text-[var(--emerald)] inline-flex items-center justify-center mb-1">
                  <Check size={16} strokeWidth={2} />
                </span>
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                  All tasks complete
                </p>
              </>
            )}
            {filter === 'completed' && (
              <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                No completed tasks yet
              </p>
            )}
            {filter === 'all' && (
              <p className="text-[13px] font-medium text-[var(--text-primary)]">No tasks yet</p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {nonEmptyGroups.map((group) => (
              <section key={group.value} aria-label={group.ariaLabel} className="flex flex-col gap-1">
                <div className="px-2 py-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: group.dotColor }}
                    />
                    <span className="text-[12px] font-medium tracking-[-0.01em] text-[var(--text-secondary)]">
                      {group.sectionLabel}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                    {group.items.length}
                  </span>
                </div>

                <ul className="flex flex-col gap-1">
                  {group.items.map((task) => {
                    const isPinned = !task.completed && pinnedTaskId === task.id;
                    const isEditing = editingId === task.id;
                    const isDragging = draggedId === task.id;
                    const isDragOver = dragOverId === task.id && draggedId !== task.id;
                    const nextMeta = PRIORITY_META[NEXT_PRIORITY[task.priority]];

                    return (
                      <li
                        key={task.id}
                        data-task-row=""
                        data-task-id={task.id}
                        draggable={!isEditing && Boolean(onReorder)}
                        onDragStart={(e) => {
                          if (!onReorder || isEditing) return;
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
                          onReorder(sourceId, task.id, task.priority);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        className={`group flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1.5 sm:gap-2.5 px-2.5 py-2 rounded-[var(--radius-ctrl)] border transition-[background-color,border-color,opacity,transform] duration-150 ${
                          isDragOver
                            ? 'ring-1 ring-[var(--accent)] border-[var(--accent)] bg-[var(--accent-soft)]/50'
                            : isPinned
                              ? 'klein-pinned-row border-[var(--border-hairline)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 hover:bg-[var(--bg-elevated)]/70'
                        } ${isDragging ? 'opacity-50 scale-[0.98]' : ''}`}
                      >
                        {onReorder && !isEditing && (
                          <span
                            aria-hidden="true"
                            title="Drag to reorder"
                            className="hidden sm:inline-flex items-center text-[var(--text-muted)]/55 hover:text-[var(--text-secondary)] cursor-grab active:cursor-grabbing shrink-0 -ml-0.5"
                          >
                            <GripVertical size={13} strokeWidth={1.8} />
                          </span>
                        )}
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={task.completed}
                          aria-label={`Mark "${task.title}" ${task.completed ? 'incomplete' : 'complete'}`}
                          onClick={(e) => handleToggleWithBurst(task, e.currentTarget)}
                          className={`toggle-squash-check btn-press h-[18px] w-[18px] rounded-[4px] border shrink-0 inline-flex items-center justify-center cursor-pointer transition-[background-color,border-color,transform] duration-150 ${
                            task.completed
                              ? 'bg-[var(--emerald)] border-[var(--emerald)] text-white'
                              : 'bg-transparent border-[var(--border-hover)] hover:border-[var(--accent)] text-transparent'
                          }`}
                        >
                          <svg viewBox="0 0 12 12" fill="none" className="h-3 w-3" aria-hidden="true">
                            <path
                              d="M2.5 6.2L5 8.7L9.5 3.5"
                              stroke="currentColor"
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeDasharray={16}
                              strokeDashoffset={task.completed ? 0 : 16}
                              style={{
                                transition: 'stroke-dashoffset 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                              }}
                            />
                          </svg>
                        </button>

                        <span className="sr-only">{task.priority} priority</span>

                        <div className="flex-1 min-w-0 basis-[calc(100%-30px)] sm:basis-auto">
                          {isEditing ? (
                            <input
                              ref={editInputRef}
                              type="text"
                              value={editingValue}
                              aria-label="Edit task title"
                              onChange={(e) => setEditingValue(e.target.value)}
                              onKeyDown={(e) => handleEditKeyDown(e, task)}
                              onBlur={() => commitEdit(task)}
                              className="w-full h-7 px-2 rounded-[var(--radius-ctrl)] border border-[var(--accent)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)]"
                            />
                          ) : (
                            <span
                              onDoubleClick={() => beginEdit(task)}
                              title={task.title}
                              className={`block line-clamp-2 sm:truncate text-[13px] leading-snug select-text ${
                                task.completed
                                  ? 'text-[var(--text-muted)] line-through'
                                  : 'text-[var(--text-primary)] font-medium'
                              }`}
                            >
                              {task.title}
                            </span>
                          )}
                        </div>

                        <div className="w-full sm:w-auto flex items-center justify-end gap-1 pl-7 sm:pl-0 shrink-0">
                          <div className="row-actions flex items-center gap-0.5">
                            {!task.completed && (
                              <button
                                type="button"
                                aria-label={`Move "${task.title}" to ${nextMeta.sectionLabel}`}
                                title={`Move to ${nextMeta.sectionLabel}`}
                                onClick={() => handleCyclePriority(task)}
                                className="btn-press h-7 sm:h-6 px-1.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: nextMeta.dotColor }}
                                />
                                <span>{nextMeta.shortLabel}</span>
                              </button>
                            )}

                            {!task.completed && !isPinned && (
                              <button
                                type="button"
                                aria-pressed={false}
                                aria-label={`Pin "${task.title}" to timer`}
                                title="Pin to timer"
                                onClick={() => onPin(task.id)}
                                className="btn-press h-7 w-7 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Target size={13.5} strokeWidth={1.5} />
                              </button>
                            )}

                            {!isEditing && (
                              <button
                                type="button"
                                aria-label={`Edit "${task.title}"`}
                                title="Edit task"
                                onClick={() => beginEdit(task)}
                                className="btn-press h-7 w-7 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil size={12.5} strokeWidth={1.5} />
                              </button>
                            )}

                            <button
                              type="button"
                              aria-label={`Delete "${task.title}"`}
                              title="Delete task"
                              onClick={() => handleDeleteWithFlip(task.id)}
                              className="btn-press h-7 w-7 sm:h-6 sm:w-6 rounded-[var(--radius-ctrl)] text-[var(--text-muted)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 size={13} strokeWidth={1.5} />
                            </button>
                          </div>

                          {!task.completed && isPinned && (
                            <button
                              type="button"
                              aria-pressed={true}
                              aria-label={`Unpin "${task.title}" from timer`}
                              title="Pinned to timer (click to unpin)"
                              onClick={() => onPin(null)}
                              className="btn-press w-6 h-6 rounded-[4px] inline-flex items-center justify-center cursor-pointer"
                            >
                              <span
                                aria-hidden="true"
                                className="w-2.5 h-2.5 rounded-[2px] bg-[var(--accent)]"
                              />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

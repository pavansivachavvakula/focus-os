import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type JSX } from 'react';
import { Archive, ArchiveRestore, ArrowUpRight, Calendar, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  formatExamCountdown,
  formatShortLocalDate,
  getDaysUntilLocalDate,
  getExamUrgency,
  getLocalDateKey,
  parseLocalDate,
} from '../lib/date';
import { Flip, gsap, prefersReducedMotion, useGSAP } from '../lib/gsapSetup';
import { attachVelocityTilt, useMagneticRef } from '../lib/interactions';
import type { Exam } from '../types';
import { AnimatedNumber } from './AnimatedNumber';

function getTomorrowDateKey(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return getLocalDateKey(tomorrow);
}

const URGENCY_BADGE_CLASSES = {
  urgent: 'text-[var(--rose)] bg-[var(--rose-soft)] border-[var(--rose)]/25',
  soon: 'text-[var(--amber)] bg-[var(--amber-soft)] border-[var(--amber)]/25',
  upcoming: 'text-[var(--text-secondary)] bg-[var(--slate-soft)] border-[var(--border-hairline)]',
  passed: 'text-[var(--text-muted)] bg-[var(--bg-elevated)] border-[var(--border-hairline)]',
} as const;

interface ExamFormProps {
  initialSubject: string;
  initialDate: string;
  initialNotes: string;
  submitLabel: string;
  onSubmit: (data: { subject: string; date: string; notes?: string }) => void;
  onCancel: () => void;
}

function ExamForm({
  initialSubject,
  initialDate,
  initialNotes,
  submitLabel,
  onSubmit,
  onCancel,
}: ExamFormProps): JSX.Element {
  const [subject, setSubject] = useState(initialSubject);
  const [date, setDate] = useState(initialDate);
  const [notes, setNotes] = useState(initialNotes);
  const [error, setError] = useState<string | null>(null);

  const subjectId = useId();
  const dateId = useId();
  const notesId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const subjectInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    subjectInputRef.current?.focus();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (!formRef.current) return;
        gsap.fromTo(
          formRef.current,
          { y: -8, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.24, ease: 'focusEase', clearProps: 'transform,opacity,visibility' }
        );
      });
      return () => mm.revert();
    },
    { scope: formRef }
  );

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const trimmedSubject = subject.trim();
    if (!trimmedSubject) {
      setError('Enter a subject name.');
      subjectInputRef.current?.focus();
      return;
    }
    if (!parseLocalDate(date)) {
      setError('Choose a valid exam date.');
      return;
    }
    const trimmedNotes = notes.trim();
    setError(null);
    onSubmit(
      trimmedNotes
        ? { subject: trimmedSubject, date, notes: trimmedNotes }
        : { subject: trimmedSubject, date }
    );
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onCancel();
        }
      }}
      noValidate
      className="flex flex-col gap-2 rounded-[var(--radius-ctrl)] border border-[var(--border-hover)] bg-[var(--segment-track)] p-2.5"
    >
      <div>
        <label htmlFor={subjectId} className="sr-only">
          Exam subject
        </label>
        <input
          ref={subjectInputRef}
          id={subjectId}
          type="text"
          required
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            if (error) setError(null);
          }}
          placeholder="e.g. Algorithms Midterm"
          className="h-8 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] focus:border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
      </div>

      <div className="grid grid-cols-1 gap-2">
        <div>
          <label htmlFor={dateId} className="sr-only">
            Exam date
          </label>
          <input
            id={dateId}
            type="date"
            required
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (error) setError(null);
            }}
            className="h-8 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] focus:border-[var(--accent)] bg-[var(--bg-surface)] px-2 text-[12px] font-mono-tabular text-[var(--text-primary)]"
          />
        </div>
        <div>
          <label htmlFor={notesId} className="sr-only">
            Notes (optional)
          </label>
          <input
            id={notesId}
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Syllabus focus (optional)"
            className="h-8 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] focus:border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-[11px] text-[var(--rose)] leading-snug">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="btn-press h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="btn-press h-7 px-3 rounded-[var(--radius-ctrl)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[12px] font-semibold text-[var(--accent-ink)] cursor-pointer"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export function ExamsCard(props: {
  exams: Exam[];
  openComposerSignal?: number;
  onOpen?: () => void;
  onAdd: (e: { subject: string; date: string; notes?: string }) => void;
  onUpdate: (id: string, e: { subject: string; date: string; notes?: string }) => void;
  onToggleArchive: (id: string) => void;
  onDelete: (id: string) => void;
}): JSX.Element {
  const { exams, openComposerSignal = 0, onOpen, onAdd, onUpdate, onToggleArchive, onDelete } =
    props;
  const [showArchived, setShowArchived] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());
  const listRef = useRef<HTMLUListElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const addBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.24, maxPx: 5 });
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const lastSignalRef = useRef(openComposerSignal);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    return attachVelocityTilt(card, { maxDeg: 1.5, perspective: 1200 });
  }, []);

  const captureFlip = (): void => {
    if (prefersReducedMotion() || !listRef.current) return;
    const rows = listRef.current.querySelectorAll('[data-exam-row]');
    if (rows.length > 0) flipStateRef.current = Flip.getState(rows);
  };

  useEffect(() => {
    if (openComposerSignal !== lastSignalRef.current) {
      lastSignalRef.current = openComposerSignal;
      setShowArchived(false);
      setEditingId(null);
      setComposerOpen(true);
    }
  }, [openComposerSignal]);

  useEffect(() => {
    const refreshDateKey = (): void => {
      const next = getLocalDateKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const id = window.setInterval(refreshDateKey, 60_000);
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') refreshDateKey();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const { upcomingCount, archivedCount, visibleItems } = useMemo(() => {
    const now = new Date();
    let upcoming = 0;
    let archived = 0;
    const activeRows: Array<{ exam: Exam; days: number | null }> = [];
    const archivedRows: Array<{ exam: Exam; days: number | null }> = [];

    for (const exam of exams) {
      const days = getDaysUntilLocalDate(exam.date, now);
      if (exam.archived) {
        archived += 1;
        archivedRows.push({ exam, days });
      } else {
        if (days !== null && days >= 0) upcoming += 1;
        activeRows.push({ exam, days });
      }
    }

    activeRows.sort((a, b) => {
      const aUp = a.days !== null && a.days >= 0;
      const bUp = b.days !== null && b.days >= 0;
      if (aUp && bUp) return a.days! - b.days!;
      if (aUp) return -1;
      if (bUp) return 1;
      const aPast = a.days !== null && a.days < 0;
      const bPast = b.days !== null && b.days < 0;
      if (aPast && bPast) return b.days! - a.days!;
      if (aPast) return -1;
      if (bPast) return 1;
      return a.exam.date.localeCompare(b.exam.date);
    });

    archivedRows.sort((a, b) => b.exam.date.localeCompare(a.exam.date));

    return {
      upcomingCount: upcoming,
      archivedCount: archived,
      visibleItems: showArchived ? archivedRows : activeRows,
    };
  }, [exams, showArchived, todayKey]);

  const listSignature = visibleItems.map((v) => v.exam.id).join('|');

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    flipStateRef.current = null;
    if (!state || !listRef.current || prefersReducedMotion()) return;
    const rows = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-exam-row]'));
    if (rows.length > 0) {
      Flip.from(state, {
        targets: rows,
        duration: 0.34,
        ease: 'focusEase',
        simple: true,
        prune: true,
      });
    }
  }, [listSignature]);

  return (
    <section
      ref={cardRef}
      aria-label="Exams"
      className="@container relative arch-card flex flex-col flex-1 min-h-0 h-full overflow-hidden"
    >
      <div className="relative z-10 px-3 @[360px]:px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              className="group/open inline-flex items-center gap-1 text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-[color] duration-150 cursor-pointer"
            >
              <h2>Exams</h2>
              <ArrowUpRight
                size={13.5}
                strokeWidth={1.75}
                className="text-[var(--text-muted)] group-hover/open:text-[var(--accent)] group-hover/open:translate-x-[1px] group-hover/open:-translate-y-[1px] transition-[color,transform] duration-150"
                aria-hidden="true"
              />
            </button>
          ) : (
            <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Exams
            </h2>
          )}
          <span
            className="text-[11px] text-[var(--text-muted)] px-1.5 py-0.5 rounded-[var(--radius-ctrl)] bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
            aria-label={`${upcomingCount} upcoming exams`}
          >
            <AnimatedNumber value={upcomingCount} />
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {archivedCount > 0 && (
            <button
              type="button"
              aria-pressed={showArchived}
              onClick={() => {
                setShowArchived((prev) => !prev);
                setComposerOpen(false);
                setEditingId(null);
              }}
              className={`btn-press h-7 px-2 rounded-[var(--radius-ctrl)] border text-[11px] font-medium whitespace-nowrap font-mono-tabular cursor-pointer ${
                showArchived
                  ? 'bg-[var(--bg-elevated)] border-[var(--border-hover)] text-[var(--text-primary)]'
                  : 'bg-transparent border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              Archived ({archivedCount})
            </button>
          )}

          <button
            ref={addBtnRef}
            type="button"
            onClick={() => {
              if (composerOpen) {
                setComposerOpen(false);
                return;
              }
              setShowArchived(false);
              setEditingId(null);
              setComposerOpen(true);
            }}
            aria-expanded={composerOpen}
            className="btn-press h-7 px-2.5 rounded-[var(--radius-ctrl)] inline-flex items-center gap-1 border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-elevated)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
          >
            <Plus
              size={13}
              strokeWidth={1.75}
              aria-hidden="true"
              className="transition-transform duration-200 ease-[var(--ease-out)]"
              style={{ transform: composerOpen ? 'rotate(45deg)' : 'rotate(0deg)' }}
            />
            <span>Add</span>
          </button>
        </div>
      </div>

      {composerOpen && (
        <div className="px-3 pt-3 shrink-0">
          <ExamForm
            initialSubject=""
            initialDate={getTomorrowDateKey()}
            initialNotes=""
            submitLabel="Save"
            onSubmit={(data) => {
              captureFlip();
              onAdd(data);
              setComposerOpen(false);
            }}
            onCancel={() => setComposerOpen(false)}
          />
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {visibleItems.length === 0 ? (
          showArchived ? (
            <div className="h-full min-h-[110px] flex flex-col items-center justify-center text-center px-4 py-6">
              <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                No archived exams
              </p>
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className="btn-press mt-2.5 h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Show active exams
              </button>
            </div>
          ) : (
            !composerOpen && (
              <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-4 py-6">
                <Calendar size={18} strokeWidth={1.5} className="text-[var(--text-muted)] mb-2" aria-hidden="true" />
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                  No exams scheduled
                </p>
                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="btn-press mt-2.5 h-7 px-3 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-elevated)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  Add exam
                </button>
              </div>
            )
          )
        ) : (
          <ul ref={listRef} className="divide-y divide-[var(--border-hairline)]">
            {visibleItems.map(({ exam, days }) => {
              if (editingId === exam.id) {
                return (
                  <li key={exam.id} className="py-1.5">
                    <ExamForm
                      initialSubject={exam.subject}
                      initialDate={exam.date}
                      initialNotes={exam.notes ?? ''}
                      submitLabel="Save"
                      onSubmit={(data) => {
                        captureFlip();
                        onUpdate(exam.id, data);
                        setEditingId(null);
                      }}
                      onCancel={() => setEditingId(null)}
                    />
                  </li>
                );
              }

              const urgency = days === null ? 'upcoming' : getExamUrgency(days);
              const isPassed = days !== null && days < 0;
              const countdownText = days !== null ? formatExamCountdown(days) : exam.date;
              const isExpanded = expandedId === exam.id;

              return (
                <li
                  key={exam.id}
                  data-exam-row=""
                  onClick={() => setExpandedId(isExpanded ? null : exam.id)}
                  className="group flex flex-col px-2 py-2 hover:bg-[var(--bg-elevated)]/65 transition-[background-color] duration-150 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[12.5px] font-medium line-clamp-2 sm:truncate ${
                          isPassed || exam.archived
                            ? 'text-[var(--text-secondary)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                        title={exam.subject}
                      >
                        {exam.subject}
                      </div>
                      <div
                        className={`font-mono-tabular text-[11px] text-[var(--text-muted)] mt-0.5 ${
                          onOpen ? 'truncate' : 'line-clamp-2 sm:truncate'
                        }`}
                      >
                        {formatShortLocalDate(exam.date)}
                        {exam.notes ? ` · ${exam.notes}` : ''}
                      </div>
                    </div>

                    <div
                      className="shrink-0 flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setComposerOpen(false);
                            setEditingId(exam.id);
                          }}
                          aria-label={`Edit ${exam.subject}`}
                          title="Edit"
                          className="row-actions btn-press w-7 h-7 sm:w-6 sm:h-6 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                        >
                          <Pencil size={12} strokeWidth={1.5} aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            captureFlip();
                            onToggleArchive(exam.id);
                          }}
                          aria-label={
                            exam.archived ? `Unarchive ${exam.subject}` : `Archive ${exam.subject}`
                          }
                          title={exam.archived ? 'Unarchive' : 'Archive'}
                          className={`${
                            isPassed
                              ? 'text-[var(--text-secondary)]'
                              : 'row-actions text-[var(--text-muted)]'
                          } btn-press w-7 h-7 sm:w-6 sm:h-6 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer`}
                        >
                          {exam.archived ? (
                            <ArchiveRestore size={12} strokeWidth={1.5} aria-hidden="true" />
                          ) : (
                            <Archive size={12} strokeWidth={1.5} aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            captureFlip();
                            onDelete(exam.id);
                          }}
                          aria-label={`Delete ${exam.subject}`}
                          title="Delete"
                          className="row-actions btn-press w-7 h-7 sm:w-6 sm:h-6 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] cursor-pointer"
                        >
                          <Trash2 size={12} strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>

                      <span
                        className={`font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-[var(--radius-pill)] border whitespace-nowrap ${URGENCY_BADGE_CLASSES[urgency]}`}
                      >
                        {countdownText}
                      </span>
                    </div>
                  </div>

                  {/* Expanding exam details drawer */}
                  <div className="expand-grid" data-open={isExpanded ? 'true' : 'false'}>
                    <div className="expand-grid-inner">
                      <div
                        className="mt-2 pt-2 border-t border-[var(--border-hairline)]/60 flex flex-col gap-1.5 text-[11.5px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-[var(--text-secondary)] leading-relaxed">
                          {exam.notes || 'No syllabus notes added yet.'}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[var(--text-muted)]">
                          <span className="font-mono-tabular">Date: {exam.date}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setComposerOpen(false);
                              setEditingId(exam.id);
                            }}
                            className="emil-press h-6 px-2 rounded-full border border-[var(--border-hairline)] hover:border-[var(--border-hover)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Edit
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

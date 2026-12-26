import { useMemo, useRef, type JSX } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { formatExamCountdown, getDaysUntilLocalDate } from '../lib/date';
import { gsap, useGSAP } from '../lib/gsapSetup';
import type { Exam } from '../types';

function shortenSubject(subject: string): string {
  const words = subject.trim().split(/\s+/);
  if (subject.length <= 16) return subject;
  if (words.length >= 2) {
    const first = words[0] ?? '';
    const last = words[words.length - 1] ?? '';
    const compact = `${first} ${last}`;
    if (compact.length <= 16) return compact;
    return first.slice(0, 12);
  }
  return `${subject.slice(0, 13)}...`;
}

export function DepartureBanner(props: {
  exams: Exam[];
  onQuickAddExam: () => void;
}): JSX.Element {
  const { exams, onQuickAddExam } = props;
  const headlineRef = useRef<HTMLDivElement>(null);

  const upcoming = useMemo(() => {
    const now = new Date();
    return exams
      .filter((e) => !e.archived)
      .map((exam) => ({ exam, days: getDaysUntilLocalDate(exam.date, now) }))
      .filter((row): row is { exam: Exam; days: number } => row.days !== null && row.days >= 0)
      .sort((a, b) => a.days - b.days);
  }, [exams]);

  const lead = upcoming[0] ?? null;
  const queued = upcoming.slice(1, 4);
  const headlineText = lead
    ? `${lead.exam.subject} — ${formatExamCountdown(lead.days)}`
    : 'No upcoming exams scheduled';

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (!headlineRef.current) return;
        gsap.to(headlineRef.current, {
          duration: 0.45,
          scrambleText: {
            text: headlineText,
            chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789— ',
            speed: 0.65,
          },
        });
      });
      return () => mm.revert();
    },
    { dependencies: [headlineText] }
  );

  return (
    <section
      aria-label="Next exam deadline"
      className="w-full shrink-0 bg-[var(--band-bg)] text-[var(--band-ink)] border-b border-black/15"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 lg:px-5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div className="min-w-0 flex flex-col">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.06em] uppercase text-[#0B0D10]/75">
            <span>Next deadline</span>
            <ArrowRight size={12} strokeWidth={2.2} aria-hidden="true" />
          </div>
          <div
            ref={headlineRef}
            className="text-[18px] sm:text-[22px] font-bold tracking-[-0.025em] leading-tight truncate text-[#0B0D10]"
            title={headlineText}
          >
            {headlineText}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {queued.map(({ exam, days }) => (
            <span
              key={exam.id}
              title={`${exam.subject} — ${formatExamCountdown(days)}`}
              className="inline-flex items-center h-7 px-3 rounded-full bg-[var(--band-pill-bg)] text-[var(--band-pill-ink)] text-[11.5px] font-medium font-mono-tabular whitespace-nowrap"
            >
              {shortenSubject(exam.subject)} · {formatExamCountdown(days)}
            </span>
          ))}

          <button
            type="button"
            onClick={onQuickAddExam}
            className="btn-press inline-flex items-center gap-1 h-7 px-3 rounded-full bg-[var(--band-pill-bg)] text-[var(--band-pill-ink)] hover:opacity-90 text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-[opacity,transform] duration-150"
          >
            <Plus size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>Add exam</span>
          </button>
        </div>
      </div>
    </section>
  );
}

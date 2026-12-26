const MS_PER_DAY = 86_400_000;
const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export type ExamUrgency = 'passed' | 'urgent' | 'soon' | 'upcoming';

function makeLocalDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(ymd: string): LocalDateParts | null {
  const match = YMD_PATTERN.exec(ymd);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const check = makeLocalDate(year, month, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function getDaysUntilLocalDate(ymd: string, now: Date = new Date()): number | null {
  const target = parseLocalDate(ymd);
  if (!target) return null;

  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return (targetUtc - nowUtc) / MS_PER_DAY;
}

export function formatShortLocalDate(ymd: string, now: Date = new Date()): string {
  const parts = parseLocalDate(ymd);
  if (!parts) return ymd;

  const date = makeLocalDate(parts.year, parts.month, parts.day);
  const sameYear = parts.year === now.getFullYear();

  return new Intl.DateTimeFormat(
    'en-US',
    sameYear
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' },
  ).format(date);
}

export function formatHeaderDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function getExamUrgency(days: number): ExamUrgency {
  if (days < 0) return 'passed';
  if (days <= 3) return 'urgent';
  if (days <= 7) return 'soon';
  return 'upcoming';
}

export function formatExamCountdown(days: number): string {
  if (days < 0) return 'Passed';
  if (days === 0) return 'Today';
  return `${days}d left`;
}

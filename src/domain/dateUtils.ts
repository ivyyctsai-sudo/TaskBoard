const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toTaipeiShiftedDate(date: Date): Date {
  // Shift UTC timestamp by +08:00 so UTC getters read Asia/Taipei wall-clock values reliably across hosts.
  return new Date(date.getTime() + TAIPEI_OFFSET_MS);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDateParts(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Return current calendar date (YYYY-MM-DD) in Asia/Taipei timezone. */
export function getTodayTaipei(now: Date = new Date()): string {
  return formatUtcDate(toTaipeiShiftedDate(now));
}

/** Return ISO-8601 timestamp string with explicit +08:00 Taipei offset. */
export function getNowIsoTaipei(now: Date = new Date()): string {
  const d = toTaipeiShiftedDate(now);
  const datePart = formatUtcDate(d);
  const timePart = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
  return `${datePart}T${timePart}+08:00`;
}

/** Return day of week (0=Sunday .. 6=Saturday) for a YYYY-MM-DD calendar date. */
export function getDayOfWeekTaipei(dateStr: string): number {
  return parseDateParts(dateStr).getUTCDay();
}

/**
 * Return signed days overdue relative to todayStr:
 * positive = overdue days, 0 = due today, negative = days remaining, null = no due date.
 */
export function getOverdueDays(dueDate: string, todayStr: string): number | null {
  if (!dueDate || !dueDate.trim()) return null;
  const dueMs = parseDateParts(dueDate.trim()).getTime();
  const todayMs = parseDateParts(todayStr).getTime();
  return Math.round((todayMs - dueMs) / DAY_MS);
}

/** Add signed calendar days to a YYYY-MM-DD date string. */
export function addDays(dateStr: string, days: number): string {
  const d = parseDateParts(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return formatUtcDate(d);
}

export type QuickDatePreset = 'today' | 'tomorrow' | 'plus3' | 'this_friday' | 'next_monday';

/** Compute target YYYY-MM-DD for quick-tap date presets. */
export function getQuickDatePreset(preset: QuickDatePreset, todayStr: string): string {
  const dow = getDayOfWeekTaipei(todayStr);
  switch (preset) {
    case 'today':
      return todayStr;
    case 'tomorrow':
      return addDays(todayStr, 1);
    case 'plus3':
      return addDays(todayStr, 3);
    case 'this_friday': {
      const offset = (5 - dow + 7) % 7;
      return addDays(todayStr, offset);
    }
    case 'next_monday': {
      const offset = (1 - dow + 7) % 7 || 7;
      return addDays(todayStr, offset);
    }
  }
}

/** Format YYYY-MM-DD into concise MM/DD display string. */
export function formatShortDate(dateStr: string): string {
  if (!dateStr || !dateStr.trim()) return '';
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[1]}/${parts[2]}`;
}

export function getChineseWeekdayLabel(dateStr: string): string {
  const labels = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
  return labels[getDayOfWeekTaipei(dateStr)] || '';
}

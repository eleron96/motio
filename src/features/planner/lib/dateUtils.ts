import { 
  startOfWeek, 
  endOfWeek, 
  addDays, 
  addWeeks, 
  addMonths,
  subDays, 
  subMonths,
  subWeeks,
  differenceInDays,
  format,
  parseISO,
  isSameDay,
  isWeekend,
  eachDayOfInterval,
} from 'date-fns';
import type { Locale as DateFnsLocale } from 'date-fns';
import { ViewMode } from '@/features/planner/types/planner';
import type { Locale as UiLocale } from '@/shared/lib/locale';
import { formatWeekdayLabel, getShortDatePatterns } from '@/shared/lib/dateFnsLocale';

export const DAY_WIDTH = 120; // pixels per day in day view
export const WEEK_DAY_WIDTH = 48; // pixels per day in week view
export const MIN_ROW_HEIGHT = 56; // minimum pixels per row
export const TASK_HEIGHT = 40; // height of task bar
export const TASK_GAP = 4; // gap between stacked tasks
export const ROW_TOP_PADDING = 8; // breathing room between row top border and the first task bar
// Free strip under the last task bar of a row. People double-click (double-tap
// on a phone) there to add a task on that day, so it is a full tap target.
export const ROW_BOTTOM_SPACE = 44;
export const HEADER_HEIGHT = 56; // pixels for timeline header (day row only)
export const SIDEBAR_WIDTH = 200; // pixels for left sidebar
const TIMELINE_VISIBLE_MONTHS = 2;

/** First and last day the Day/Week timeline renders around `currentDate`. */
export const getVisibleRange = (
  currentDate: string,
  viewMode: ViewMode,
): { start: Date; end: Date } => {
  const date = parseISO(currentDate);
  let start = subMonths(date, TIMELINE_VISIBLE_MONTHS);
  let end = addMonths(date, TIMELINE_VISIBLE_MONTHS);

  if (viewMode === 'week') {
    start = startOfWeek(start, { weekStartsOn: 1 });
    end = endOfWeek(end, { weekStartsOn: 1 });
  }

  return { start, end };
};

export const getVisibleDays = (
  currentDate: string,
  viewMode: ViewMode,
): Date[] => eachDayOfInterval(getVisibleRange(currentDate, viewMode));

export const getDayWidth = (viewMode: ViewMode): number => {
  if (viewMode === 'day') return DAY_WIDTH;
  return WEEK_DAY_WIDTH;
};

export const getTaskPosition = (
  startDate: string,
  endDate: string,
  visibleDays: Date[],
  dayWidth: number
): { left: number; width: number } | null => {
  if (visibleDays.length === 0) return null;
  
  const taskStart = parseISO(startDate);
  const taskEnd = parseISO(endDate);
  const firstVisibleDay = visibleDays[0];
  const lastVisibleDay = visibleDays[visibleDays.length - 1];
  
  // Check if task is visible at all
  if (taskEnd < firstVisibleDay || taskStart > lastVisibleDay) {
    return null;
  }
  
  const startOffset = differenceInDays(taskStart, firstVisibleDay);
  // Defensive: never let an inverted range (end < start) produce a zero/negative
  // width — such a bar collapses and visually overlaps its neighbours. Floor at
  // one day so legacy/out-of-range data still renders as a sane block.
  const duration = Math.max(1, differenceInDays(taskEnd, taskStart) + 1);

  const left = startOffset * dayWidth;
  const width = duration * dayWidth - 4; // 4px gap

  return { left, width };
};

/**
 * Smallest end date a task may have: its own start date. A task can't end before
 * it begins. Dates are `yyyy-MM-dd`, so lexical comparison matches chronology.
 */
export const getMinEndDate = (startDate: string): string => startDate;

/**
 * Whether a date field holds a whole `yyyy-MM-dd` day. A browser date field
 * reports an empty string while the person is still typing or has cleared a
 * part of it; such a value must not reach the task, or every date computed
 * from it (reminder, repeat end) is invalid.
 */
export const isCompleteDateValue = (value: string): boolean => (
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseISO(value).getTime())
);

/** Force a range to satisfy `end >= start` by pushing the end up to the start. */
export const clampTaskDates = (
  startDate: string,
  endDate: string,
): { startDate: string; endDate: string } => ({
  startDate,
  endDate: endDate < startDate ? startDate : endDate,
});

export const formatDateRange = (
  startDate: string,
  endDate: string,
  dateLocale?: DateFnsLocale,
): string => {
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  const formatOptions = dateLocale ? { locale: dateLocale } : undefined;
  const patterns = getShortDatePatterns(dateLocale);

  if (isSameDay(start, end)) {
    return format(start, patterns.dayWithYear, formatOptions);
  }

  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${format(start, patterns.sameMonthStart, formatOptions)} - ${format(end, patterns.sameMonthEnd, formatOptions)}`;
  }
  
  return `${format(start, patterns.day, formatOptions)} - ${format(end, patterns.dayWithYear, formatOptions)}`;
};

export const formatDayHeader = (
  date: Date,
  viewMode: ViewMode,
  dateLocale?: DateFnsLocale,
  uiLocale: UiLocale = 'en',
): { day: string; date: string } => {
  const day = viewMode === 'day'
    ? formatWeekdayLabel(date, uiLocale, { style: 'abbreviated', dateLocale })
    : formatWeekdayLabel(date, uiLocale, { style: 'narrow', dateLocale });

  if (viewMode === 'day') {
    return {
      day,
      date: format(date, 'd'),
    };
  }
  return {
    day,
    date: format(date, 'd'),
  };
};

export const isToday = (date: Date): boolean => {
  return isSameDay(date, new Date());
};

export const shouldApplyHolidayHatch = (
  dayKey: string,
  weekend: boolean,
  holidayDates?: Set<string>,
): boolean => {
  if (weekend) return false;
  return Boolean(holidayDates?.has(dayKey));
};

export const calculateNewDates = (
  originalStart: string,
  originalEnd: string,
  daysDelta: number
): { startDate: string; endDate: string } => {
  const start = parseISO(originalStart);
  const end = parseISO(originalEnd);
  
  return {
    startDate: format(addDays(start, daysDelta), 'yyyy-MM-dd'),
    endDate: format(addDays(end, daysDelta), 'yyyy-MM-dd'),
  };
};

export const calculateResizedDates = (
  originalStart: string,
  originalEnd: string,
  edge: 'left' | 'right',
  daysDelta: number
): { startDate: string; endDate: string } => {
  const start = parseISO(originalStart);
  const end = parseISO(originalEnd);
  
  if (edge === 'left') {
    const newStart = addDays(start, daysDelta);
    // Ensure start doesn't go past end
    if (newStart > end) {
      return { startDate: format(end, 'yyyy-MM-dd'), endDate: format(end, 'yyyy-MM-dd') };
    }
    return { startDate: format(newStart, 'yyyy-MM-dd'), endDate: format(end, 'yyyy-MM-dd') };
  } else {
    const newEnd = addDays(end, daysDelta);
    // Ensure end doesn't go before start
    if (newEnd < start) {
      return { startDate: format(start, 'yyyy-MM-dd'), endDate: format(start, 'yyyy-MM-dd') };
    }
    return { startDate: format(start, 'yyyy-MM-dd'), endDate: format(newEnd, 'yyyy-MM-dd') };
  }
};


export { isWeekend, format, parseISO, addDays, subDays, addWeeks, subWeeks, differenceInDays };

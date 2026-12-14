import { addDays, format, parseISO } from 'date-fns';
import type { Task } from '@/features/planner/types/planner';

export interface TaskReminder {
  daysBefore: number;
  /** Minutes after midnight on each recipient's clock. */
  timeMinutes: number;
}

/** Matches the server fallback for reminders created before migration 0193. */
export const DEFAULT_REMINDER_TIME_MINUTES = 9 * 60;
export const LAST_REMINDER_TIME_MINUTES = 24 * 60 - 1;

/** The choices the task card offers: on the start day, 1 or 2 days before, a week before. */
export const TASK_REMINDER_DAY_OPTIONS: readonly number[] = [0, 1, 2, 7];

const MAX_REMINDER_DAYS_BEFORE = 30;

/** A stored value → a usable one: a whole number of days within the allowed range, else no reminder. */
export const normalizeReminderDaysBefore = (value: unknown): number | null => (
  typeof value === 'number'
    && Number.isInteger(value)
    && value >= 0
    && value <= MAX_REMINDER_DAYS_BEFORE
    ? value
    : null
);

export const normalizeReminderTimeMinutes = (value: unknown): number | null => (
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= LAST_REMINDER_TIME_MINUTES
    ? value
    : null
);

export const getTaskReminder = (task: Pick<Task, 'reminderDaysBefore' | 'reminderTimeMinutes'>): TaskReminder | null => {
  const daysBefore = normalizeReminderDaysBefore(task.reminderDaysBefore);
  if (daysBefore === null) return null;
  return {
    daysBefore,
    timeMinutes: normalizeReminderTimeMinutes(task.reminderTimeMinutes) ?? DEFAULT_REMINDER_TIME_MINUTES,
  };
};

/** The day (YYYY-MM-DD) a reminder is sent on. */
export const getTaskReminderDate = (startDate: string, daysBefore: number): string => (
  format(addDays(parseISO(startDate), -daysBefore), 'yyyy-MM-dd')
);

/** The editor can preview only their own local time. The server uses each assignee's zone. */
export const isTaskReminderPast = (
  startDate: string,
  daysBefore: number,
  now: Date,
  timeMinutes = DEFAULT_REMINDER_TIME_MINUTES,
): boolean => {
  const moment = addDays(parseISO(startDate), -daysBefore);
  moment.setHours(0, timeMinutes, 0, 0);
  return moment.getTime() <= now.getTime();
};

/**
 * The task fields to write when the reminder changes. The time zone of whoever
 * sets it is stored alongside: assignees whose own zone the server does not
 * know yet are reminded on this clock.
 */
export const buildTaskReminderUpdate = (
  reminder: TaskReminder | null,
  timeZone: string | null,
): Pick<Task, 'reminderDaysBefore' | 'reminderTimeMinutes' | 'reminderTimeZone'> => ({
  reminderDaysBefore: reminder?.daysBefore ?? null,
  reminderTimeMinutes: reminder?.timeMinutes ?? null,
  reminderTimeZone: reminder ? timeZone : null,
});

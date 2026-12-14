import React from 'react';
import { plural, t } from '@lingui/macro';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { ResponsiveSelect } from '@/shared/ui/responsive-select';
import { formatDayAndMonth } from '@/shared/lib/dateFnsLocale';
import { useLocaleStore } from '@/shared/store/localeStore';
import {
  DEFAULT_REMINDER_TIME_MINUTES,
  LAST_REMINDER_TIME_MINUTES,
  TASK_REMINDER_DAY_OPTIONS,
  getTaskReminderDate,
  isTaskReminderPast,
  normalizeReminderTimeMinutes,
  type TaskReminder,
} from '@/shared/domain/taskReminder';

interface TaskReminderFieldProps {
  value: TaskReminder | null;
  onChange: (reminder: TaskReminder | null) => void;
  /** The task's first day (YYYY-MM-DD): the reminder is counted from it. */
  startDate: string;
  assigneeCount: number;
  disabled?: boolean;
  idPrefix: string;
}

const NO_REMINDER = 'none';
const MS_PER_MINUTE = 60_000;

// Both the hint and the last available minute of today can change while the card is open.
const useCurrentMinute = () => {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const untilNextMinute = MS_PER_MINUTE - Date.now() % MS_PER_MINUTE;
    const timer = window.setTimeout(() => setNow(new Date()), untilNextMinute);
    return () => window.clearTimeout(timer);
  }, [now]);
  return now;
};

const timeInputValue = (minutes: number) => (
  [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':')
);

const reminderOptionLabel = (daysBefore: number) => {
  if (daysBefore === 0) return t`On the start day`;
  if (daysBefore === 7) return t`1 week before`;
  return plural(daysBefore, { one: '# day before', other: '# days before' });
};

/** "Remind the assignees N days before the task starts" — one field of the task parameters. */
export const TaskReminderField: React.FC<TaskReminderFieldProps> = ({
  value,
  onChange,
  startDate,
  assigneeCount,
  disabled = false,
  idPrefix,
}) => {
  const locale = useLocaleStore((state) => state.locale);
  const daysBefore = value?.daysBefore ?? null;
  const timeMinutes = value?.timeMinutes ?? DEFAULT_REMINDER_TIME_MINUTES;
  // Native time controls emit intermediate hours and minutes. Commit once so a
  // repeating task asks for the scope only after the full time has been entered.
  const [draftMinutes, setDraftMinutes] = React.useState<number | null>(null);
  const previewMinutes = draftMinutes ?? timeMinutes;
  const now = useCurrentMinute();

  const dayOptions = daysBefore === null || TASK_REMINDER_DAY_OPTIONS.includes(daysBefore)
    ? TASK_REMINDER_DAY_OPTIONS
    : [...TASK_REMINDER_DAY_OPTIONS, daysBefore].sort((left, right) => left - right);

  const options = [
    { value: NO_REMINDER, label: t`No reminder` },
    ...dayOptions.map((day) => ({
      value: String(day),
      label: reminderOptionLabel(day),
      // Keep today available even when the default time has passed.
      disabled: day !== daysBefore && isTaskReminderPast(startDate, day, now, LAST_REMINDER_TIME_MINUTES),
    })),
  ];

  const hint = (() => {
    if (daysBefore === null) return null;
    if (isTaskReminderPast(startDate, daysBefore, now, previewMinutes)) {
      return t`This time has already passed in your time zone. Choose a later time or day.`;
    }
    if (assigneeCount === 0) {
      return t`Add an assignee: the reminder goes to the people on the task.`;
    }
    const dateLabel = formatDayAndMonth(getTaskReminderDate(startDate, daysBefore), locale);
    // Format the chosen wall-clock time without converting it to another zone.
    const timeLabel = new Intl.DateTimeFormat(locale, {
      hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
    }).format(previewMinutes * MS_PER_MINUTE);
    return t`Assignees get a notification on ${dateLabel} at ${timeLabel} in their time zone.`;
  })();

  const triggerId = `${idPrefix}-reminder`;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={triggerId}>{t`Reminder`}</Label>
      <ResponsiveSelect
        value={daysBefore === null ? NO_REMINDER : String(daysBefore)}
        onValueChange={(next) => onChange(next === NO_REMINDER ? null : { daysBefore: Number(next), timeMinutes })}
        disabled={disabled}
        triggerId={triggerId}
        title={t`Reminder`}
        placeholder={t`No reminder`}
        triggerClassName="bg-background text-left"
        valueClassName="truncate text-left"
        options={options}
      />
      {value && (
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${triggerId}-time`}>{t`Reminder time`}</Label>
          <Input
            id={`${triggerId}-time`}
            type="time"
            step={60}
            disabled={disabled}
            className="h-11 w-auto shrink-0 px-2 tabular-nums md:h-10"
            value={timeInputValue(previewMinutes)}
            onChange={(event) => {
              const minutes = event.currentTarget.valueAsNumber / MS_PER_MINUTE;
              setDraftMinutes(normalizeReminderTimeMinutes(minutes));
            }}
            onBlur={() => {
              setDraftMinutes(null);
              if (previewMinutes !== timeMinutes) onChange({ ...value, timeMinutes: previewMinutes });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
          />
        </div>
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
};

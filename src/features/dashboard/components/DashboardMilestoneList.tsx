import React from 'react';
import { addMonths, addWeeks, endOfDay, format, isWithinInterval, parseISO, startOfDay } from 'date-fns';
import { plural, t } from '@lingui/macro';
import { cn } from '@/shared/lib/classNames';
import { formatProjectLabel } from '@/shared/lib/projectLabels';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { useLocaleStore } from '@/shared/store/localeStore';
import { getShortDatePatterns, resolveDateFnsLocale } from '@/shared/lib/dateFnsLocale';
import { DEFAULT_NEUTRAL_COLOR, getPlateTextColors } from '@/shared/lib/colors';
import { formatShortDateRange, getPeriodRange, isCalendarPeriod } from '@/features/dashboard/lib/dashboardUtils';
import type {
  DashboardMilestone,
  DashboardOption,
  DashboardPeriod,
  DashboardWidgetSize,
} from '@/features/dashboard/types/dashboard';

// Matches `space-y-1` on the list.
const MILESTONE_LIST_ROW_GAP_PX = 4;
const MILESTONE_MORE_ROW_RESERVE_PX = 24;

const stopPropagation = (event: React.SyntheticEvent) => event.stopPropagation();

interface DashboardMilestoneListProps {
  milestones: DashboardMilestone[];
  projects: DashboardOption[];
  period: DashboardPeriod;
  size: DashboardWidgetSize;
  showPeriod: boolean;
  contentGapClass: string;
}

interface MilestonePlateProps {
  title: string;
  projectLabel: string;
  dateLabel: string;
  color: string;
}

/**
 * One milestone on a plate in its project's colour, like a task on the timeline.
 * The hairline keeps a white project's plate visible on the white card.
 */
const MilestonePlate = React.forwardRef<HTMLDivElement, MilestonePlateProps>(({
  title,
  projectLabel,
  dateLabel,
  color,
}, ref) => {
  const { textColor, secondaryTextColor } = getPlateTextColors(color);
  return (
    <div
      ref={ref}
      className="flex items-start justify-between gap-3 rounded-md px-2 py-1 ring-1 ring-inset ring-black/10"
      style={{ backgroundColor: color, color: textColor }}
    >
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 break-words text-sm font-medium">{title}</div>
        <div className="truncate text-xs" style={{ color: secondaryTextColor }}>{projectLabel}</div>
      </div>
      <div className="shrink-0 whitespace-nowrap text-xs leading-5">{dateLabel}</div>
    </div>
  );
});
MilestonePlate.displayName = 'MilestonePlate';

/**
 * Milestones from today to the end of the widget's period. As many rows as fit
 * the widget are shown — measured on a hidden copy of the whole list — and the
 * rest collapse into a "+N more" line that opens them in a scrollable list.
 */
export const DashboardMilestoneList: React.FC<DashboardMilestoneListProps> = ({
  milestones,
  projects,
  period,
  size,
  showPeriod,
  contentGapClass,
}) => {
  const locale = useLocaleStore((state) => state.locale);
  const dateLocale = React.useMemo(() => resolveDateFnsLocale(locale), [locale]);
  const projectNameById = new Map(
    projects.map((project) => [project.id, formatProjectLabel(project.name, project.code)]),
  );
  const projectColorById = new Map(
    projects.map((project) => [project.id, project.color ?? DEFAULT_NEUTRAL_COLOR]),
  );
  const plateProps = (milestone: DashboardMilestone): MilestonePlateProps => ({
    title: milestone.title,
    projectLabel: projectNameById.get(milestone.projectId) ?? t`No project`,
    dateLabel: format(parseISO(milestone.date), getShortDatePatterns(dateLocale).day, { locale: dateLocale }),
    color: projectColorById.get(milestone.projectId) ?? DEFAULT_NEUTRAL_COLOR,
  });
  const now = new Date();
  // A calendar period (this week, next month…) shows its own days; the other
  // periods look ahead from today, as they always did.
  const calendarRange = isCalendarPeriod(period) ? getPeriodRange(period, now) : null;
  const milestoneRangeStart = calendarRange ? startOfDay(parseISO(calendarRange.startDate)) : startOfDay(now);
  const milestoneRangeEnd = calendarRange
    ? endOfDay(parseISO(calendarRange.endDate))
    : endOfDay(
      period === 'day'
        ? now
        : period === 'week'
          ? addWeeks(now, 1)
          : addMonths(now, 1),
    );
  const periodLabel = formatShortDateRange(
    format(milestoneRangeStart, 'yyyy-MM-dd'),
    format(milestoneRangeEnd, 'yyyy-MM-dd'),
    dateLocale,
  );
  const milestonesInRange = milestones
    .filter((milestone) => isWithinInterval(parseISO(milestone.date), {
      start: milestoneRangeStart,
      end: milestoneRangeEnd,
    }))
    .sort((a, b) => {
      if (a.date === b.date) return a.title.localeCompare(b.title, locale);
      return a.date.localeCompare(b.date);
    });
  const milestoneListViewportRef = React.useRef<HTMLDivElement | null>(null);
  const milestoneMeasureRefs = React.useRef(new Map<string, HTMLDivElement>());
  const fallbackMilestoneLimit = size === 'small' ? 2 : size === 'medium' ? 4 : 6;
  const [dynamicMilestoneLimit, setDynamicMilestoneLimit] = React.useState(fallbackMilestoneLimit);
  const setMilestoneMeasureRef = React.useCallback((milestoneId: string) => (node: HTMLDivElement | null) => {
    if (!node) {
      milestoneMeasureRefs.current.delete(milestoneId);
      return;
    }
    milestoneMeasureRefs.current.set(milestoneId, node);
  }, []);

  React.useEffect(() => {
    const validIds = new Set(milestonesInRange.map((milestone) => milestone.id));
    Array.from(milestoneMeasureRefs.current.keys()).forEach((milestoneId) => {
      if (!validIds.has(milestoneId)) {
        milestoneMeasureRefs.current.delete(milestoneId);
      }
    });
  }, [milestonesInRange]);

  const recalculateMilestoneLimit = React.useCallback(() => {
    const viewport = milestoneListViewportRef.current;
    if (!viewport) return;
    const availableHeight = viewport.clientHeight;
    if (!availableHeight) return;

    const rowHeights = milestonesInRange
      .map((milestone) => milestoneMeasureRefs.current.get(milestone.id)?.offsetHeight ?? 0)
      .filter((height) => height > 0);

    if (rowHeights.length === 0) {
      setDynamicMilestoneLimit(Math.min(fallbackMilestoneLimit, milestonesInRange.length));
      return;
    }

    let usedHeight = 0;
    let visibleCount = 0;
    for (let index = 0; index < rowHeights.length; index += 1) {
      const rowHeight = rowHeights[index];
      const rowGap = index > 0 ? MILESTONE_LIST_ROW_GAP_PX : 0;
      const hasHiddenRowsAfter = index < rowHeights.length - 1;
      const moreIndicatorReserve = hasHiddenRowsAfter
        ? MILESTONE_MORE_ROW_RESERVE_PX + (visibleCount > 0 ? MILESTONE_LIST_ROW_GAP_PX : 0)
        : 0;
      const nextHeight = usedHeight + rowGap + rowHeight;
      if (nextHeight + moreIndicatorReserve > availableHeight) break;
      usedHeight = nextHeight;
      visibleCount += 1;
    }

    const normalizedLimit = Math.min(
      rowHeights.length,
      Math.max(visibleCount, rowHeights.length > 0 ? 1 : 0),
    );
    setDynamicMilestoneLimit(normalizedLimit);
  }, [milestonesInRange, fallbackMilestoneLimit]);

  React.useLayoutEffect(() => {
    recalculateMilestoneLimit();
    const viewport = milestoneListViewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(recalculateMilestoneLimit);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [recalculateMilestoneLimit, locale]);

  const milestoneLimit = Math.min(
    milestonesInRange.length,
    Math.max(1, dynamicMilestoneLimit || fallbackMilestoneLimit),
  );
  const visibleMilestones = milestonesInRange.slice(0, milestoneLimit);
  const hiddenMilestones = milestonesInRange.slice(milestoneLimit);
  const moreLabel = plural(hiddenMilestones.length, { one: '+# more milestone', other: '+# more milestones' });

  return (
    <div className={cn('flex h-full min-h-0 flex-col', contentGapClass)}>
      {milestonesInRange.length ? (
        <div ref={milestoneListViewportRef} className="relative flex-1 min-h-0 overflow-hidden">
          <div className="space-y-1 text-xs">
            {visibleMilestones.map((milestone) => (
              <MilestonePlate key={milestone.id} {...plateProps(milestone)} />
            ))}
            {hiddenMilestones.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  {/* As tall as MILESTONE_MORE_ROW_RESERVE_PX, so a finger can hit it. */}
                  <button
                    type="button"
                    className="flex h-6 items-center text-xs text-muted-foreground underline-offset-4 hover:underline"
                  >
                    {moreLabel}
                  </button>
                </PopoverTrigger>
                {/* React events leave the portal for the dashboard under it: a
                    double click would add a widget there, a right click open the
                    widget's menu, a sideways swipe turn the page on a phone. */}
                <PopoverContent
                  align="start"
                  collisionPadding={8}
                  aria-label={moreLabel}
                  // The list has nothing to focus in it: it takes the focus itself
                  // and scrolls with the arrow keys.
                  tabIndex={0}
                  data-swipe-ignore
                  // A finger held on the list would open the widget's menu: Radix
                  // counts a long press on it unless the event is handled. It is
                  // not stopped, or a tap outside would no longer close the list.
                  onPointerDown={(event) => { if (event.pointerType !== 'mouse') event.preventDefault(); }}
                  onDoubleClick={stopPropagation}
                  onContextMenu={stopPropagation}
                  className="max-h-[min(20rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain p-3 text-xs"
                >
                  <ul className="grid gap-2">
                    {hiddenMilestones.map((milestone) => {
                      const { title, dateLabel, color } = plateProps(milestone);
                      return (
                        <li key={milestone.id} className="flex items-start gap-2">
                          <span
                            aria-hidden
                            className="mt-1 h-2 w-2 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
                            style={{ backgroundColor: color }}
                          />
                          <span className="min-w-0 flex-1 break-words">{title}</span>
                          <span className="shrink-0 text-muted-foreground">{dateLabel}</span>
                        </li>
                      );
                    })}
                  </ul>
                </PopoverContent>
              </Popover>
            )}
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 opacity-0">
            <div className="space-y-1 text-xs">
              {milestonesInRange.map((milestone) => (
                <MilestonePlate
                  key={`measure-${milestone.id}`}
                  ref={setMilestoneMeasureRef(milestone.id)}
                  {...plateProps(milestone)}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          {t`No milestones`}
        </div>
      )}
      {showPeriod && <div className="text-xs text-muted-foreground">{periodLabel}</div>}
    </div>
  );
};

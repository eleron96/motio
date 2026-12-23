import { describe, expect, it } from 'vitest';
import { formatShortDateRange } from '@/features/dashboard/lib/dashboardUtils';
import { formatDashboardChartTooltipLabel } from '@/features/dashboard/lib/dashboardChartLabels';
import { formatDateRange } from '@/features/planner/lib/dateUtils';
import { resolveDateFnsLocale } from '@/shared/lib/dateFnsLocale';

// Each language writes a short date in its own order: "Dec 23", "23 дек.", "23. Dez.".
describe.each([
  {
    locale: 'en',
    range: 'Dec 23 - Jan 23',
    chart: 'Dec 23, 2026',
    task: { day: 'Dec 23, 2026', month: 'Dec 23 - 28, 2026', year: 'Dec 23 - Jan 5, 2027' },
  },
  {
    locale: 'ru',
    range: '23 дек. - 23 янв.',
    chart: '23 дек. 2026',
    task: { day: '23 дек. 2026', month: '23 - 28 дек. 2026', year: '23 дек. - 5 янв. 2027' },
  },
  {
    locale: 'de',
    range: '23. Dez. - 23. Jan.',
    chart: '23. Dez. 2026',
    task: { day: '23. Dez. 2026', month: '23. - 28. Dez. 2026', year: '23. Dez. - 5. Jan. 2027' },
  },
] as const)('short dates in $locale', ({ locale, range, chart, task }) => {
  const dateLocale = resolveDateFnsLocale(locale);

  it('writes the period of a dashboard widget', () => {
    expect(formatShortDateRange('2026-12-23', '2027-01-23', dateLocale)).toBe(range);
  });

  it('writes the day in a chart tooltip', () => {
    expect(formatDashboardChartTooltipLabel('line', '2026-12-23', dateLocale)).toBe(chart);
  });

  it('writes the dates of a task', () => {
    expect(formatDateRange('2026-12-23', '2026-12-23', dateLocale)).toBe(task.day);
    expect(formatDateRange('2026-12-23', '2026-12-28', dateLocale)).toBe(task.month);
    expect(formatDateRange('2026-12-23', '2027-01-05', dateLocale)).toBe(task.year);
  });
});

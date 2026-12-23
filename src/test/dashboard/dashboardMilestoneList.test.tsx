import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
  plural: (value: number, forms: { one: string; other: string }) => (
    (value === 1 ? forms.one : forms.other).replace('#', String(value))
  ),
}));

import { DashboardMilestoneList } from '@/features/dashboard/components/DashboardMilestoneList';
import { DEFAULT_NEUTRAL_COLOR } from '@/shared/lib/colors';
import { useLocaleStore } from '@/shared/store/localeStore';
import type { DashboardMilestone, DashboardOption } from '@/features/dashboard/types/dashboard';

const projects: DashboardOption[] = [
  { id: 'light', name: 'North', code: 'NRT', color: '#a3d5ff' },
  { id: 'dark', name: 'South', color: '#1e3a8a' },
  { id: 'plain', name: 'West' },
];

const milestone = (id: string, projectId: string, date: string): DashboardMilestone => ({
  id,
  title: `Milestone ${id}`,
  projectId,
  date,
  includeInWorkload: true,
});

const renderList = (milestones: DashboardMilestone[]) => render(
  <DashboardMilestoneList
    milestones={milestones}
    projects={projects}
    period="month"
    size="medium"
    showPeriod={false}
    contentGapClass="gap-2"
  />,
);

// The list keeps a hidden copy of itself for measuring; the first match is the visible one.
const plate = (title: string) => {
  const node = screen.getAllByText(title)[0].closest<HTMLElement>('[style*="background-color"]');
  if (!node) throw new Error(`No plate around "${title}"`);
  return node;
};

describe('DashboardMilestoneList', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    useLocaleStore.setState({ locale: 'en' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('puts each milestone on a plate in its project colour', () => {
    renderList([milestone('1', 'light', '2026-12-25'), milestone('2', 'dark', '2026-12-28')]);

    expect(plate('Milestone 1')).toHaveStyle({ backgroundColor: '#a3d5ff' });
    expect(within(plate('Milestone 1')).getByText('[NRT] North')).toBeInTheDocument();
    expect(within(plate('Milestone 1')).getByText('Dec 25')).toBeInTheDocument();
    expect(plate('Milestone 2')).toHaveStyle({ backgroundColor: '#1e3a8a' });
  });

  it('writes dark text on a light plate and light text on a dark one', () => {
    renderList([milestone('1', 'light', '2026-12-25'), milestone('2', 'dark', '2026-12-28')]);

    expect(plate('Milestone 1')).toHaveStyle({ color: '#14181F' });
    expect(plate('Milestone 2')).toHaveStyle({ color: '#f8fafc' });
    // The date takes the plate's own text colour, as the title does, not a fainter one.
    expect(within(plate('Milestone 2')).getByText('Dec 28').style.color).toBe('');
    expect(within(plate('Milestone 2')).getByText('South').style.color).not.toBe('');
  });

  it('writes the day before the month in Russian', () => {
    useLocaleStore.setState({ locale: 'ru' });
    renderList([milestone('1', 'light', '2026-12-25')]);

    expect(within(plate('Milestone 1')).getByText('25 дек.')).toBeInTheDocument();
  });

  it('falls back to the neutral colour without a project or a project colour', () => {
    renderList([milestone('1', 'plain', '2026-12-25'), milestone('2', 'gone', '2026-12-28')]);

    expect(plate('Milestone 1')).toHaveStyle({ backgroundColor: DEFAULT_NEUTRAL_COLOR });
    expect(plate('Milestone 2')).toHaveStyle({ backgroundColor: DEFAULT_NEUTRAL_COLOR });
    expect(within(plate('Milestone 2')).getByText('No project')).toBeInTheDocument();
  });
});

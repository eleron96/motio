import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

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
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/shared/ui/context-menu';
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

  // A medium widget shows four rows when it can't be measured (as in jsdom).
  const sixMilestones = [25, 26, 27, 28, 29, 30].map((day, index) => (
    milestone(String(index + 1), 'light', `2026-12-${day}`)
  ));

  it('opens the milestones that did not fit on a click, not on hover', () => {
    renderList(sixMilestones);
    const more = screen.getByRole('button', { name: '+2 more milestones' });
    expect(more).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(more);

    const list = screen.getByRole('dialog', { name: '+2 more milestones' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Milestone 5Dec 29',
      'Milestone 6Dec 30',
    ]);
    expect(more).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(more);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('moves the focus into the list, so arrow keys scroll it, and back on Escape', async () => {
    renderList(sixMilestones);
    const more = screen.getByRole('button', { name: '+2 more milestones' });
    more.focus();
    fireEvent.click(more);

    const list = screen.getByRole('dialog');
    expect(list).toHaveFocus();
    expect(list).toHaveAttribute('tabindex', '0');

    fireEvent.keyDown(list, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(more).toHaveFocus());
  });

  it('keeps the clicks inside the list away from the dashboard under it', () => {
    // The dashboard adds a widget on a double click and opens the widget's menu
    // on a right click; React events reach it even from a portal.
    const onDoubleClick = vi.fn();
    const onContextMenu = vi.fn();
    render(
      <div onDoubleClick={onDoubleClick} onContextMenu={onContextMenu}>
        <DashboardMilestoneList
          milestones={sixMilestones}
          projects={projects}
          period="month"
          size="medium"
          showPeriod={false}
          contentGapClass="gap-2"
        />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: '+2 more milestones' }));

    const row = within(screen.getByRole('dialog')).getByText('Milestone 5');
    fireEvent.doubleClick(row);
    fireEvent.contextMenu(row);

    expect(onDoubleClick).not.toHaveBeenCalled();
    expect(onContextMenu).not.toHaveBeenCalled();
    expect(row.closest('[data-swipe-ignore]')).not.toBeNull();
  });

  it('does not open the menu of the widget under a finger held on the list', () => {
    // Timers too this time, and only a fresh start fakes them.
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    render(
      <ContextMenu>
        <ContextMenuTrigger>
          <DashboardMilestoneList
            milestones={sixMilestones}
            projects={projects}
            period="month"
            size="medium"
            showPeriod={false}
            contentGapClass="gap-2"
          />
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Remove widget</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );
    const holdFinger = (element: HTMLElement) => {
      const press = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
      Object.defineProperty(press, 'pointerType', { value: 'touch' });
      fireEvent(element, press);
      act(() => { vi.advanceTimersByTime(750); });
    };
    fireEvent.click(screen.getByRole('button', { name: '+2 more milestones' }));

    holdFinger(within(screen.getByRole('dialog')).getByText('Milestone 5'));
    expect(screen.queryByText('Remove widget')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // The widget itself still answers to a long press.
    holdFinger(plate('Milestone 1'));
    expect(screen.getByText('Remove widget')).toBeInTheDocument();
  });
});

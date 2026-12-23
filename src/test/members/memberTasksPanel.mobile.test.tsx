import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemberTasksPanel } from '@/features/members/components/MemberTasksPanel';
import { useIsMobile } from '@/shared/hooks/use-mobile';
import { useLocaleStore } from '@/shared/store/localeStore';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));

vi.mock('@/shared/hooks/use-mobile', () => ({
  useIsMobile: vi.fn(),
}));

const useIsMobileMock = vi.mocked(useIsMobile);

describe('MemberTasksPanel mobile', () => {
  beforeEach(() => {
    useIsMobileMock.mockReset();
  });

  afterEach(() => {
    useLocaleStore.setState({ locale: 'en' });
  });

  const renderPanel = (overrides: Record<string, unknown> = {}) => render(
      <MemberTasksPanel
        selectedAssignee={{ id: 'a1', name: 'Ivan Petrov', isActive: true } as never}
        taskScope="current"
        onChangeTaskScope={vi.fn()}
        memberTaskCountsDate="2026-03-07"
        search=""
        onSearchChange={vi.fn()}
        statusFilterLabel="All statuses"
        setStatusPreset={vi.fn()}
        statuses={[{ id: 's1', name: 'Done', emoji: null } as never]}
        statusFilterIds={[]}
        onToggleStatus={vi.fn()}
        projectFilterLabel="All projects"
        projectOptions={[{ id: 'p1', name: 'Website redesign', code: 'WEB', color: '#3b82f6', archived: false } as never]}
        projectFilterIds={[]}
        onToggleProject={vi.fn()}
        pastFromDate=""
        onPastFromDateChange={vi.fn()}
        pastToDate=""
        onPastToDateChange={vi.fn()}
        pastSort="end_desc"
        onPastSortChange={vi.fn()}
        onClearFilters={vi.fn()}
        onRefresh={vi.fn()}
        selectedAssigneeId="a1"
        tasksLoading={false}
        selectedCount={0}
        onDeleteSelected={vi.fn()}
        tasksError=""
        displayTaskRows={[
          {
            key: 'task-1',
            task: {
              id: 'task-1',
              title: 'Prepare project brief',
              statusId: 's1',
              projectId: 'p1',
              startDate: '2026-03-10',
              endDate: '2026-03-11',
            } as never,
            taskIds: ['task-1'],
            repeatMeta: null,
          },
        ]}
        allVisibleSelected={false}
        someVisibleSelected={false}
        onToggleAll={vi.fn()}
        statusById={new Map([['s1', { id: 's1', name: 'Done', emoji: null } as never]])}
        projectById={new Map([['p1', { id: 'p1', name: 'Website redesign', code: 'WEB', color: '#3b82f6', archived: false } as never]])}
        selectedTaskIds={new Set<string>()}
        onSelectTask={vi.fn()}
        onToggleTask={vi.fn()}
        taskScopePageSize={100}
        displayTotalCount={1}
        pageIndex={1}
        totalPages={1}
        onPrevPage={vi.fn()}
        onNextPage={vi.fn()}
        {...overrides}
      />,
  );

  it.each([false, true])('writes the task dates in the interface language (phone: %s)', (isMobile) => {
    useIsMobileMock.mockReturnValue(isMobile);
    useLocaleStore.setState({ locale: 'ru' });
    renderPanel();

    expect(screen.getByText('10 - 11 мар. 2026')).toBeInTheDocument();
  });

  it('renders member task cards instead of a table on mobile', () => {
    useIsMobileMock.mockReturnValue(true);

    renderPanel();

    expect(screen.queryByRole('columnheader', { name: 'Task' })).not.toBeInTheDocument();
    expect(screen.getByText('Prepare project brief')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('[WEB] Website redesign')).toBeInTheDocument();
    expect(screen.getByText('Mar 10 - 11, 2026')).toBeInTheDocument();
  });

  it('puts the filters on their own screen and counts what is applied', async () => {
    useIsMobileMock.mockReturnValue(true);
    const user = userEvent.setup();

    renderPanel({ search: 'brief', statusFilterIds: ['s1'] });

    // The accordion of popovers is gone; one button carries the count.
    expect(screen.queryByText('Search & filters')).not.toBeInTheDocument();
    const filtersButton = screen.getByRole('button', { name: /Filters/ });
    expect(filtersButton).toHaveTextContent('2');

    await user.click(filtersButton);

    const filtersScreen = await screen.findByRole('dialog');
    // Statuses and projects are plain rows now, not a floating scroller. The
    // chosen status reports itself as pressed, which also tells the preset
    // button of the same name apart from the status row.
    expect(within(filtersScreen).getByRole('button', { name: 'Done', pressed: true })).toBeInTheDocument();
    expect(within(filtersScreen).getByText('[WEB] Website redesign')).toBeInTheDocument();
    expect(within(filtersScreen).getByDisplayValue('brief')).toBeInTheDocument();
  });
});

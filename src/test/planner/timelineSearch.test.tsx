import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTaskSearchStore } from '@/features/planner/store/taskSearchStore';
import type { TaskSearchHit } from '@/features/planner/types/planner';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((text, part, index) => text + part + (values[index] ?? ''), '')
  ),
}));

const mocks = vi.hoisted(() => ({
  focusNext: vi.fn(),
  focusPrevious: vi.fn(),
  openFocused: vi.fn(),
  focusHit: vi.fn(),
}));
vi.mock('@/features/planner/hooks/useTimelineTaskSearch', () => ({
  useTimelineTaskSearchRunner: () => undefined,
  useTimelineTaskSearchNavigation: () => mocks,
}));
vi.mock('@/features/planner/store/plannerStore', () => {
  const state = { selectedTaskId: null, projects: [] };
  return {
    usePlannerStore: Object.assign(
      (select: (planner: typeof state) => unknown) => select(state),
      { getState: () => state },
    ),
  };
});
vi.mock('@/shared/store/localeStore', () => ({
  useLocaleStore: (select: (state: { locale: string }) => unknown) => select({ locale: 'en' }),
}));

import { TimelineSearch } from '@/features/planner/components/timeline/TimelineSearch';
import { TimelineSearchStrip } from '@/features/planner/components/timeline/TimelineSearchStrip';

describe('timeline search field', () => {
  beforeEach(() => {
    useTaskSearchStore.getState().closeSearch();
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('announces task and subtask search while keeping the closed trigger icon-only', () => {
    render(<TimelineSearch />);
    const trigger = screen.getByRole('button', { name: 'Search tasks and subtasks' });
    expect(trigger.textContent).toBe('');
    expect(trigger.title).toMatch(/^Search tasks and subtasks \((⌘K|Ctrl\+K)\)$/);

    fireEvent.click(trigger);

    const input = screen.getByRole('textbox', { name: 'Search tasks and subtasks' });
    expect(input).toHaveAttribute('placeholder', 'Find a task or subtask');
    fireEvent.change(input, { target: { value: 'Review' } });
    expect(useTaskSearchStore.getState().query).toBe('Review');
  });

  it('keeps the shortcut and next-result navigation available', () => {
    render(<TimelineSearch />);
    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true });
    const input = screen.getByRole('textbox', { name: 'Search tasks and subtasks' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(mocks.focusNext).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('timeline search when the server did not search', () => {
  const FAILED = "Couldn't search all tasks: only the loaded ones were checked";
  const hit: TaskSearchHit = {
    id: 'task-1', title: 'Review the offer', projectId: null, assigneeIds: [],
    statusId: 'open', typeId: 'task', priority: null, tagIds: [], repeatId: null, description: undefined,
    startDate: '2026-11-06', endDate: '2026-11-06',
  };
  const renderSearch = (patch: Partial<ReturnType<typeof useTaskSearchStore.getState>>) => {
    useTaskSearchStore.setState({ open: true, query: 'review', serverFailed: true, ...patch });
    return render(<><TimelineSearch /><TimelineSearchStrip /></>);
  };

  beforeEach(() => {
    useTaskSearchStore.getState().closeSearch();
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('says so instead of "Nothing found"', () => {
    renderSearch({ hits: [] });
    expect(screen.queryByText('Nothing found')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(FAILED);
  });

  it('still says "Nothing found" when the server did search', () => {
    renderSearch({ hits: [], serverFailed: false });
    expect(screen.getByText('Nothing found')).toBeInTheDocument();
    expect(screen.queryByText(FAILED)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('says so next to the matches found among the loaded tasks', () => {
    renderSearch({ hits: [hit], visibleRange: { start: '2026-11-01', end: '2026-11-30' } });
    expect(screen.getByText('1 of 1 on screen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review the offer' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(FAILED);
  });

  it('retries, and announces the failure anew if the retry fails too', () => {
    const before = useTaskSearchStore.getState().retrySeq;
    renderSearch({ hits: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(useTaskSearchStore.getState().retrySeq).toBe(before + 1);

    act(() => { useTaskSearchStore.setState({ searching: true }); });
    expect(screen.getByRole('status')).toHaveTextContent('Searching…');
    act(() => { useTaskSearchStore.setState({ searching: false }); });
    expect(screen.getByRole('status')).toHaveTextContent(FAILED);
  });

  it('puts the cursor back in the field on "Retry", which may disappear', () => {
    renderSearch({ hits: [] });
    const retry = screen.getByRole('button', { name: 'Retry' });
    retry.focus();
    fireEvent.click(retry);
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('announces the failure in a line that was already there', () => {
    renderSearch({ hits: [], visibleRange: null, serverFailed: false });
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();
    act(() => { useTaskSearchStore.setState({ serverFailed: true }); });
    expect(line).toHaveTextContent(FAILED);
  });

  it('truncates a long translation rather than pushing "Retry" off the strip', () => {
    renderSearch({ hits: [] });
    const message = screen.getByRole('status');
    expect(message).toHaveClass('min-w-0', 'truncate');
    expect(message).toHaveAttribute('title', FAILED);
    expect(screen.getByRole('button', { name: 'Retry' })).toHaveClass('shrink-0');
  });
});

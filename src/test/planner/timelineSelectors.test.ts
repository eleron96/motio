import { describe, expect, it } from 'vitest';
import { Assignee, Filters, Project, Task } from '@/features/planner/types/planner';
import {
  buildTimelineDisplayRows,
  calculateTimelineRowHeights,
  groupTasksByTimelineRow,
  selectFilteredTasks,
  selectTaskStateRanks,
  selectTimelineGroupItems,
  selectVisibleAssignees,
} from '@/features/planner/lib/timelineSelectors';
import { ROW_BOTTOM_SPACE, ROW_TOP_PADDING, TASK_GAP, TASK_HEIGHT } from '@/features/planner/lib/dateUtils';

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 'task-id',
  title: 'Task',
  projectId: null,
  assigneeIds: [],
  startDate: '2026-02-20',
  endDate: '2026-02-20',
  statusId: 'status-1',
  typeId: 'type-1',
  priority: null,
  tagIds: [],
  description: null,
  repeatId: null,
  ...overrides,
});

const makeAssignee = (overrides: Partial<Assignee>): Assignee => ({
  id: 'assignee-id',
  name: 'Assignee',
  isActive: true,
  email: null,
  phone: null,
  ...overrides,
});

const makeProject = (overrides: Partial<Project>): Project => ({
  id: 'project-id',
  name: 'Project',
  code: null,
  color: '#000000',
  archived: false,
  customerId: null,
  ownerGroupId: null,
  status: null,
  ...overrides,
});

const makeFilters = (overrides?: Partial<Filters>): Filters => ({
  projectIds: [],
  assigneeIds: [],
  groupIds: [],
  statusIds: [],
  typeIds: [],
  tagIds: [],
  hideUnassigned: false,
  ...overrides,
});

describe('timelineSelectors', () => {
  it('filters tasks by combined planner filters and group mapping', () => {
    const assignees = [
      makeAssignee({ id: 'a1', name: 'Ann', isActive: true }),
      makeAssignee({ id: 'a2', name: 'Bob', isActive: true }),
    ];
    const tasks = [
      makeTask({ id: 't1', projectId: 'p1', assigneeIds: ['a1'], statusId: 's1', typeId: 'type-a', tagIds: ['tag-1'] }),
      makeTask({ id: 't2', projectId: 'p2', assigneeIds: ['a2'], statusId: 's1', typeId: 'type-a', tagIds: ['tag-1'] }),
      makeTask({ id: 't3', projectId: null, assigneeIds: [], statusId: 's1', typeId: 'type-a', tagIds: [] }),
      makeTask({ id: 't4', projectId: 'p1', assigneeIds: ['a1'], statusId: 's2', typeId: 'type-b', tagIds: ['tag-2'] }),
    ];

    const filtered = selectFilteredTasks(
      tasks,
      makeFilters({
        projectIds: ['p1'],
        assigneeIds: ['a1'],
        groupIds: ['g1'],
        statusIds: ['s1'],
        typeIds: ['type-a'],
        tagIds: ['tag-1'],
      }),
      new Map([['a1', 'g1'], ['a2', 'g2']]),
      assignees,
    );

    expect(filtered.map((task) => task.id)).toEqual(['t1']);

    const withoutUnassigned = selectFilteredTasks(
      tasks,
      makeFilters({ hideUnassigned: true }),
      new Map([['a1', 'g1']]),
      assignees,
    );
    expect(withoutUnassigned.some((task) => task.id === 't3')).toBe(false);
  });

  it('hides tasks assigned only to disabled assignees', () => {
    const assignees = [
      makeAssignee({ id: 'a1', name: 'Ann', isActive: true }),
      makeAssignee({ id: 'a2', name: 'Bob', isActive: false }),
    ];
    const tasks = [
      makeTask({ id: 'disabled-only', assigneeIds: ['a2'] }),
      makeTask({ id: 'mixed', assigneeIds: ['a1', 'a2'] }),
      makeTask({ id: 'active-only', assigneeIds: ['a1'] }),
      makeTask({ id: 'unassigned', assigneeIds: [] }),
    ];

    const filtered = selectFilteredTasks(tasks, makeFilters(), new Map(), assignees);
    expect(filtered.map((task) => task.id)).toEqual(['mixed', 'active-only', 'unassigned']);
  });

  it('applies assignee and group filters only in assignee mode', () => {
    const assignees = [
      makeAssignee({ id: 'a1', name: 'Ann' }),
      makeAssignee({ id: 'a2', name: 'Bob' }),
      makeAssignee({ id: 'a3', name: 'Cara' }),
    ];
    const filters = makeFilters({ assigneeIds: ['a1', 'a3'], groupIds: ['g1'] });
    const map = new Map([['a1', 'g1'], ['a2', 'g2']]);

    const assigneeMode = selectVisibleAssignees({
      groupMode: 'assignee',
      filteredAssignees: assignees,
      filters,
      assigneeGroupMap: map,
    });
    expect(assigneeMode.map((assignee) => assignee.id)).toEqual(['a1']);

    const projectMode = selectVisibleAssignees({
      groupMode: 'project',
      filteredAssignees: assignees,
      filters,
      assigneeGroupMap: map,
    });
    expect(projectMode.map((assignee) => assignee.id)).toEqual(['a1', 'a2', 'a3']);
  });

  describe('order of project rows', () => {
    const projectRows = (projects: Project[], trackedProjectIds?: string[]) => selectTimelineGroupItems({
      groupMode: 'project',
      visibleAssignees: [],
      projects,
      trackedProjectIds,
      myAssigneeId: null,
    }).map((row) => row.id);

    const north = makeProject({ id: 'north', name: 'North' });
    const east = makeProject({ id: 'east', name: 'East', code: 'ZZ' });
    const west = makeProject({ id: 'west', name: 'West' });

    it('puts tracked projects first, then goes by name, whatever order the database returned', () => {
      expect(projectRows([west, north, east], ['west'])).toEqual(['west', 'east', 'north']);
      expect(projectRows([north, east, west], ['west'])).toEqual(['west', 'east', 'north']);
      // Before the tracked ones are known: by name.
      expect(projectRows([west, north, east])).toEqual(['east', 'north', 'west']);
    });

    it('keeps projects with the same name in one order', () => {
      const first = makeProject({ id: 'a', name: 'Site', code: 'S1' });
      const second = makeProject({ id: 'b', name: 'Site', code: 'S2' });
      expect(projectRows([second, first])).toEqual(['a', 'b']);
      expect(projectRows([first, second])).toEqual(['a', 'b']);
    });

    it('leaves the projects array of the store as it was', () => {
      const projects = [west, north, east];
      projectRows(projects, ['north']);
      expect(projects).toEqual([west, north, east]);
    });
  });

  it('builds timeline groups, row lanes and display rows', () => {
    const assignees = [
      makeAssignee({ id: 'a2', name: 'Bob' }),
      makeAssignee({ id: 'a1', name: 'Ann' }),
      makeAssignee({ id: 'a3', name: 'Mike' }),
    ];
    const projects = [
      makeProject({ id: 'p1', name: 'Alpha', code: 'AL' }),
      makeProject({ id: 'p2', name: 'Beta', code: null }),
    ];

    const assigneeGroups = selectTimelineGroupItems({
      groupMode: 'assignee',
      visibleAssignees: assignees,
      projects,
      myAssigneeId: 'a3',
    });
    expect(assigneeGroups.map((group) => group.id)).toEqual(['a3', 'a1', 'a2']);

    const projectGroups = selectTimelineGroupItems({
      groupMode: 'project',
      visibleAssignees: assignees,
      projects,
      myAssigneeId: null,
    });
    expect(projectGroups.map((group) => group.name)).toEqual(['[AL] Alpha', 'Beta']);

    const rowTasks = groupTasksByTimelineRow({
      filteredTasks: [
        makeTask({ id: 'shared', assigneeIds: ['a1', 'a2'], startDate: '2026-02-20', endDate: '2026-02-22' }),
        makeTask({ id: 'a1-only', assigneeIds: ['a1'], startDate: '2026-02-21', endDate: '2026-02-23' }),
        makeTask({ id: 'no-assignee', assigneeIds: [] }),
      ],
      groupItems: assigneeGroups,
      groupMode: 'assignee',
    });

    expect(rowTasks.a1.map((task) => task.id)).toEqual(['shared', 'a1-only']);
    expect(rowTasks.a2.map((task) => task.id)).toEqual(['shared']);
    expect(rowTasks.unassigned.map((task) => task.id)).toEqual(['no-assignee']);

    const heights = calculateTimelineRowHeights(rowTasks, {
      minRowHeight: 56,
      taskHeight: 40,
      taskGap: 4,
    });
    expect(heights.a1).toBeGreaterThan(56);

    const displayRows = buildTimelineDisplayRows({
      groupItems: assigneeGroups,
      tasksByRow: rowTasks,
      rowHeights: heights,
      groupMode: 'assignee',
      assigneeFilterCount: 0,
      hideUnassigned: false,
      labels: {
        unassigned: 'Unassigned',
        noProject: 'No project',
      },
      minRowHeight: 56,
      assigneeRowGap: 20,
    });
    expect(displayRows.map((row) => row.id)).toEqual(['a3', 'a1', 'a2', 'unassigned']);

    const hiddenUnassignedRows = buildTimelineDisplayRows({
      groupItems: assigneeGroups,
      tasksByRow: rowTasks,
      rowHeights: heights,
      groupMode: 'assignee',
      assigneeFilterCount: 1,
      hideUnassigned: true,
      labels: {
        unassigned: 'Unassigned',
        noProject: 'No project',
      },
      minRowHeight: 56,
      assigneeRowGap: 20,
    });
    expect(hiddenUnassignedRows.some((row) => row.id === 'unassigned')).toBe(false);
  });

  it('treats the time-off lane as a minimum, not as an added lane', () => {
    const rowTasks = {
      // A task that does NOT overlap the bar keeps lane 0 — the row stays one lane.
      a1: [{ ...makeTask({ id: 't1', assigneeIds: ['a1'] }), lane: 0 }],
      // No tasks at all: the bar is the row's only lane.
      a2: [],
      // A task the packer already pushed под the bar — two lanes.
      a3: [{ ...makeTask({ id: 't3', assigneeIds: ['a3'] }), lane: 1 }],
    };
    const options = { minRowHeight: 56, taskHeight: 40, taskGap: 4 };

    const base = calculateTimelineRowHeights(rowTasks, options);
    // One lane: 8 top + 40 bar + 44 free below = 92 (getMaxLanes returns 1 for
    // an empty row); two lanes add one more bar and its 4px gap.
    expect(base.a1).toBe(92);
    expect(base.a2).toBe(92);
    expect(base.a3).toBe(136);

    const withTimeOff = calculateTimelineRowHeights(rowTasks, {
      ...options,
      minLanesByRow: { a1: 1, a2: 1, a3: 1 },
    });
    // The regression this replaced: a1 used to grow by a lane and left an
    // empty strip above its task on every day outside the period.
    expect(withTimeOff.a1).toBe(92);
    expect(withTimeOff.a2).toBe(92);
    expect(withTimeOff.a3).toBe(136);
  });

  it('leaves a tap-sized free strip under the last bar of a busy row', () => {
    const options = { minRowHeight: 56, taskHeight: TASK_HEIGHT, taskGap: TASK_GAP };
    for (let lanes = 1; lanes <= 5; lanes += 1) {
      const rowTasks = {
        a1: Array.from({ length: lanes }, (_, lane) => ({
          ...makeTask({ id: `t${lane}`, assigneeIds: ['a1'] }),
          lane,
        })),
      };
      const height = calculateTimelineRowHeights(rowTasks, options).a1;
      const lastBarBottom = ROW_TOP_PADDING + (lanes - 1) * (TASK_HEIGHT + TASK_GAP) + TASK_HEIGHT;
      expect(height - lastBarBottom).toBe(ROW_BOTTOM_SPACE);
      expect(ROW_BOTTOM_SPACE).toBeGreaterThanOrEqual(44);
    }
  });

  it('packs task lanes around the reserved period, per row', () => {
    const rowTasks = groupTasksByTimelineRow({
      filteredTasks: [
        makeTask({ id: 'before', assigneeIds: ['a1'], startDate: '2026-08-01', endDate: '2026-08-05' }),
        makeTask({ id: 'during', assigneeIds: ['a1'], startDate: '2026-08-12', endDate: '2026-08-14' }),
        // Same dates, different person — nobody reserved a lane in that row.
        makeTask({ id: 'other', assigneeIds: ['a2'], startDate: '2026-08-12', endDate: '2026-08-14' }),
      ],
      groupItems: [
        { id: 'a1', name: 'A1', color: undefined },
        { id: 'a2', name: 'A2', color: undefined },
      ],
      groupMode: 'assignee',
      reservedLaneZeroByRow: { a1: [{ startDate: '2026-08-10', endDate: '2026-08-23' }] },
    });

    expect(rowTasks.a1.find((task) => task.id === 'before')?.lane).toBe(0);
    expect(rowTasks.a1.find((task) => task.id === 'during')?.lane).toBe(1);
    expect(rowTasks.a2.find((task) => task.id === 'other')?.lane).toBe(0);
  });

  it('lays open tasks out above done ones and done above cancelled, per row', () => {
    const statuses = [
      { id: 'open', name: 'In progress', isFinal: false, isCancelled: false },
      { id: 'done', name: 'Done', isFinal: true, isCancelled: false },
      { id: 'cancelled', name: 'Cancelled', isFinal: true, isCancelled: true },
    ];
    const rowTasks = groupTasksByTimelineRow({
      filteredTasks: [
        makeTask({ id: 'cancelled', assigneeIds: ['a1'], statusId: 'cancelled' }),
        makeTask({ id: 'done', assigneeIds: ['a1'], statusId: 'done' }),
        makeTask({ id: 'open', assigneeIds: ['a1'], statusId: 'open' }),
      ],
      groupItems: [{ id: 'a1', name: 'A1', color: undefined }],
      groupMode: 'assignee',
      stateRanks: selectTaskStateRanks(statuses),
    });

    expect(['open', 'done', 'cancelled'].map((id) => rowTasks.a1.find((task) => task.id === id)?.lane)).toEqual([0, 1, 2]);
  });
});

describe('selectTaskStateRanks', () => {
  const status = (id: string, name: string, isFinal = false, isCancelled = false) => ({ id, name, isFinal, isCancelled });

  it('ranks done statuses 1 and cancelled ones 2, and leaves open ones out', () => {
    const ranks = selectTaskStateRanks([
      status('todo', 'To do'),
      status('doing', 'In progress'),
      status('done', 'Done', true),
      status('cancelled', 'Cancelled', true, true),
    ]);

    expect([...ranks]).toEqual([['done', 1], ['cancelled', 2]]);
  });

  it('counts a status as cancelled the way its bars are drawn: by the flag or by the name', () => {
    const ranks = selectTaskStateRanks([
      status('flag-only', 'Dropped', false, true),
      status('old-ru', '🚫 Отменена', true),
      status('old-en', 'Cancelled'),
    ]);

    expect([...ranks.values()]).toEqual([2, 2, 2]);
  });

  it('keeps the same map while the ranks are the same, so the layout is not redone', () => {
    const first = selectTaskStateRanks([status('todo', 'To do'), status('done', 'Done', true)]);

    // Reloaded, renamed, a new open status added: nothing the layout depends on.
    const reloaded = selectTaskStateRanks(
      [status('todo', 'Backlog'), status('review', 'Review'), status('done', 'Shipped', true)],
      first,
    );
    expect(reloaded).toBe(first);

    const reopened = selectTaskStateRanks([status('todo', 'To do'), status('done', 'Done')], first);
    expect(reopened).not.toBe(first);
    expect(reopened.size).toBe(0);

    const swapped = selectTaskStateRanks([status('todo', 'To do'), status('done', 'Done', true, true)], first);
    expect(swapped).not.toBe(first);
    expect(swapped.get('done')).toBe(2);
  });
});

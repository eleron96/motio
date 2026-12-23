import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type RealtimePayload = {
  eventType: string;
  old: { id?: unknown; task_id?: unknown } | null;
  new: { id?: unknown; task_id?: unknown } | null;
};

type QueryResult<T> = Promise<{ data: T; error: { message: string } | null }>;

type QueryContext = {
  workspaceId: string;
};

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const emptyResult = { data: [], error: null };

const supabaseMocks = vi.hoisted(() => {
  let taskHandler: ((payload: RealtimePayload) => void) | null = null;
  let milestoneHandler: ((payload: RealtimePayload) => void) | null = null;
  let taskCommentHandler: ((payload: RealtimePayload) => void) | null = null;
  let timeOffHandler: ((payload: RealtimePayload) => void) | null = null;
  let statusHandler: ((status: string) => void) | null = null;

  const channelApi = {
    on: vi.fn((
      _event: string,
      filter: { table?: string },
      handler: (payload: RealtimePayload) => void,
    ) => {
      if (filter.table === 'tasks') {
        taskHandler = handler;
      }
      if (filter.table === 'milestones') {
        milestoneHandler = handler;
      }
      if (filter.table === 'task_comments') {
        taskCommentHandler = handler;
      }
      if (filter.table === 'time_off') {
        timeOffHandler = handler;
      }
      return channelApi;
    }),
    subscribe: vi.fn((handler: (status: string) => void) => {
      statusHandler = handler;
      return channelApi;
    }),
  };

  return {
    from: vi.fn(),
    rpc: vi.fn(),
    channel: vi.fn(() => channelApi),
    removeChannel: vi.fn(),
    getSession: vi.fn(),
    emitTaskUpsert: (taskId: string) => {
      if (!taskHandler) {
        throw new Error('Task realtime handler is not attached');
      }
      taskHandler({
        eventType: 'INSERT',
        old: null,
        new: { id: taskId },
      });
    },
    emitTaskDelete: (taskId: string) => {
      if (!taskHandler) {
        throw new Error('Task realtime handler is not attached');
      }
      taskHandler({
        eventType: 'DELETE',
        old: { id: taskId },
        new: null,
      });
    },
    emitMilestoneUpsert: (milestoneId: string) => {
      if (!milestoneHandler) {
        throw new Error('Milestone realtime handler is not attached');
      }
      milestoneHandler({
        eventType: 'INSERT',
        old: null,
        new: { id: milestoneId },
      });
    },
    emitTaskCommentUpsert: (taskId: string) => {
      if (!taskCommentHandler) {
        throw new Error('Task comment realtime handler is not attached');
      }
      taskCommentHandler({
        eventType: 'INSERT',
        old: null,
        new: { task_id: taskId },
      });
    },
    hasTimeOffSubscription: () => timeOffHandler !== null,
    emitTimeOffChange: () => {
      if (!timeOffHandler) {
        throw new Error('Time off realtime handler is not attached');
      }
      timeOffHandler({
        eventType: 'DELETE',
        old: { id: 'time-off-1' },
        new: null,
      });
    },
    emitStatus: (status: string) => {
      if (!statusHandler) {
        throw new Error('Realtime status handler is not attached');
      }
      statusHandler(status);
    },
  };
});

vi.mock('@/shared/lib/supabaseClient', () => ({
  supabase: {
    from: supabaseMocks.from,
    rpc: supabaseMocks.rpc,
    channel: supabaseMocks.channel,
    removeChannel: supabaseMocks.removeChannel,
    auth: { getSession: supabaseMocks.getSession },
  },
}));

const toastMock = vi.hoisted(() => (
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), custom: vi.fn() })
));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((text, part, index) => text + part + (values[index] ?? ''), '')
  ),
}));

const boardRepoMocks = vi.hoisted(() => ({
  fetchBoardTaskIds: vi.fn(),
  fetchTaskDeltaSince: vi.fn(),
}));

vi.mock('@/infrastructure/tasks/boardTasksRepository', () => ({
  fetchBoardTasks: vi.fn(),
  fetchBoardTaskIds: boardRepoMocks.fetchBoardTaskIds,
  fetchTaskDeltaSince: boardRepoMocks.fetchTaskDeltaSince,
}));

import { usePlannerLiveSync } from '@/features/planner/hooks/usePlannerLiveSync';
import { useAuthStore } from '@/features/auth/store/authStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';

const workspaceOne = 'ws-live-1';
const workspaceTwo = 'ws-live-2';
const INITIAL_RECONCILE_DELAY_MS = 15_000;

const rangeFor = (workspaceId: string) => ({
  start: '2026-03-01',
  end: '2026-03-31',
  viewMode: 'week' as const,
  workspaceId,
});

const taskRowFor = (workspaceId: string, id = 'task-1') => ({
  id,
  workspace_id: workspaceId,
  title: `Realtime task ${workspaceId}`,
  project_id: null,
  assignee_id: null,
  assignee_ids: [],
  start_date: '2026-03-10',
  end_date: '2026-03-11',
  status_id: 'status-open',
  type_id: 'type-task',
  priority: 'medium' as const,
  tag_ids: [],
  description: null,
  repeat_id: null,
  updated_at: '2026-03-10T10:00:00.000Z',
});

type RealtimeHandlers = {
  taskFlush?: (ids: string[], ctx: QueryContext) => QueryResult<unknown[]>;
  taskDelta?: (ctx: QueryContext) => QueryResult<unknown[]>;
  taskIds?: (ctx: QueryContext) => QueryResult<Array<{ id: string }>>;
  milestoneFlush?: (ids: string[], ctx: QueryContext) => QueryResult<unknown[]>;
  milestoneDelta?: (ctx: QueryContext) => QueryResult<unknown[]>;
  milestoneIds?: (ctx: QueryContext) => QueryResult<Array<{ id: string }>>;
  taskCommentDelta?: (
    ctx: QueryContext,
  ) => QueryResult<Array<{ task_id: string | null; updated_at: string }>>;
  /** The person's own row in the workspace. */
  ownMembership?: (ctx: QueryContext) => QueryResult<Array<{ user_id: string }> | null>;
  /** The workspaces the person is in, as fetchWorkspaces loads them. */
  workspaceList?: () => QueryResult<unknown[] | null>;
};

const createRealtimeFromMock = (handlers: RealtimeHandlers = {}) => {
  const taskFlush = handlers.taskFlush ?? (() => Promise.resolve(emptyResult));
  const taskDelta = handlers.taskDelta ?? (() => Promise.resolve(emptyResult));
  const taskIds = handlers.taskIds ?? (() => Promise.resolve(emptyResult));
  const milestoneFlush = handlers.milestoneFlush ?? (() => Promise.resolve(emptyResult));
  const milestoneDelta = handlers.milestoneDelta ?? (() => Promise.resolve(emptyResult));
  const milestoneIds = handlers.milestoneIds ?? (() => Promise.resolve(emptyResult));
  const taskCommentDelta = handlers.taskCommentDelta ?? (() => Promise.resolve(emptyResult));

  return (table: string) => {
    if (table === 'tasks') {
      return {
        select: (_columns: string) => ({
          eq: (_field: string, workspaceId: string) => {
            const ctx: QueryContext = { workspaceId };
            return {
              in: (_inField: string, ids: string[]) => taskFlush(ids, ctx),
              gt: (_gtField: string, _since: string) => ({
                gte: (_gteField: string, _start: string) => ({
                  lte: (_lteField: string, _end: string) => ({
                    order: (_orderField: string, _opts: { ascending: boolean }) => ({
                      limit: (_limit: number) => taskDelta(ctx),
                    }),
                  }),
                }),
              }),
              gte: (_gteField: string, _start: string) => ({
                lte: (_lteField: string, _end: string) => taskIds(ctx),
              }),
            };
          },
        }),
      };
    }

    if (table === 'milestones') {
      return {
        select: (_columns: string) => ({
          eq: (_field: string, workspaceId: string) => {
            const ctx: QueryContext = { workspaceId };
            return {
              in: (_inField: string, ids: string[]) => milestoneFlush(ids, ctx),
              gt: (_gtField: string, _since: string) => ({
                order: (_orderField: string, _opts: { ascending: boolean }) => ({
                  limit: (_limit: number) => milestoneDelta(ctx),
                }),
              }),
              // Milestone queries are not windowed by date: the id-list query
              // awaits the builder right after `.eq(...)`, so the chain object
              // itself must be thenable.
              then: (...args: Parameters<QueryResult<Array<{ id: string }>>['then']>) => (
                milestoneIds(ctx).then(...args)
              ),
            };
          },
        }),
      };
    }

    if (table === 'task_comments') {
      return {
        select: (_columns: string) => ({
          eq: (_field: string, workspaceId: string) => {
            const ctx: QueryContext = { workspaceId };
            return {
              gt: (_gtField: string, _since: string) => ({
                order: (_orderField: string, _opts: { ascending: boolean }) => ({
                  limit: (_limit: number) => taskCommentDelta(ctx),
                }),
              }),
            };
          },
        }),
      };
    }

    if (table === 'time_off') {
      // The sync re-reads the window's absences on reconnect and on time_off
      // events; no absences unless a test supplies its own.
      const builder = {
        select: () => builder,
        eq: () => builder,
        gte: () => builder,
        lte: () => Promise.resolve({ data: [], error: null }),
      };
      return builder;
    }

    if (table === 'workspace_members' && handlers.ownMembership && handlers.workspaceList) {
      const { ownMembership, workspaceList } = handlers;
      return {
        select: (_columns: string) => ({
          eq: (field: string, value: string) => (
            field === 'workspace_id'
              ? { eq: (_userField: string, _userId: string) => ownMembership({ workspaceId: value }) }
              : workspaceList()
          ),
        }),
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  };
};

const LiveSyncProbe = ({
  workspaceId,
  loadedRange,
}: {
  workspaceId: string | null;
  loadedRange: ReturnType<typeof rangeFor> | null;
}) => {
  usePlannerLiveSync(workspaceId, loadedRange);
  return null;
};

describe('usePlannerLiveSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();

    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.clear === 'function') {
      window.localStorage.clear();
    }

    usePlannerStore.getState().reset();
    usePlannerStore.setState({ timelineInteractingUntil: Date.now() + 5_000 });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskFlush: async () => ({ data: [taskRowFor(workspaceOne)], error: null }),
    }));
    supabaseMocks.rpc.mockResolvedValue({ data: [], error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('subscribes to time_off and refetches the window when a record changes', async () => {
    const timeOffRows = [{
      id: 'time-off-1',
      workspace_id: workspaceOne,
      assignee_id: 'assignee-1',
      start_date: '2026-08-03',
      end_date: '2026-08-07',
      note: 'vacation',
    }];
    supabaseMocks.from.mockImplementation((table: string) => {
      if (table !== 'time_off') {
        return createRealtimeFromMock()(table);
      }
      const builder = {
        select: () => builder,
        eq: () => builder,
        gte: () => builder,
        lte: () => Promise.resolve({ data: timeOffRows, error: null }),
      };
      return builder;
    });

    render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    expect(supabaseMocks.hasTimeOffSubscription()).toBe(true);

    act(() => {
      supabaseMocks.emitTimeOffChange();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });

    expect(usePlannerStore.getState().timeOff).toEqual([{
      id: 'time-off-1',
      assigneeId: 'assignee-1',
      startDate: '2026-08-03',
      endDate: '2026-08-07',
      note: 'vacation',
    }]);
  });

  it('reschedules deferred upserts and applies them after interaction window ends', async () => {
    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitTaskUpsert('task-1');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });

    expect(supabaseMocks.from).not.toHaveBeenCalled();
    expect(usePlannerStore.getState().tasks).toHaveLength(0);

    usePlannerStore.setState({ timelineInteractingUntil: 0 });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(220);
    });

    expect(supabaseMocks.from).toHaveBeenCalledWith('tasks');
    expect(usePlannerStore.getState().tasks.map((task) => task.id)).toEqual(['task-1']);

    view.unmount();
  });

  it('keeps an open task outside the window only while a board scope claims it', async () => {
    const farOpenRow = {
      ...taskRowFor(workspaceOne, 'far-open'),
      start_date: '2027-01-10',
      end_date: '2027-01-11',
    };
    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskFlush: async () => ({ data: [farOpenRow], error: null }),
    }));
    usePlannerStore.setState({ timelineInteractingUntil: 0 });

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    // No board: the row is outside the window, so it is not cached.
    act(() => {
      supabaseMocks.emitTaskUpsert('far-open');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });
    expect(usePlannerStore.getState().tasks).toHaveLength(0);

    // Board on (read live, no resubscribe): the same event now lands in the cache.
    usePlannerStore.setState({
      boardScope: {
        workspaceId: workspaceOne,
        openStatusIds: ['status-open'],
        recentlySince: '2026-03-01T00:00:00.000Z',
      },
    });
    act(() => {
      supabaseMocks.emitTaskUpsert('far-open');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });
    expect(usePlannerStore.getState().tasks.map((task) => task.id)).toEqual(['far-open']);
    expect(supabaseMocks.channel).toHaveBeenCalledTimes(1);

    // Closed long ago and outside the window: no scope claims it, so it leaves.
    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskFlush: async () => ({
        data: [{ ...farOpenRow, status_id: 'status-done', updated_at: '2026-02-01T00:00:00.000Z' }],
        error: null,
      }),
    }));
    act(() => {
      supabaseMocks.emitTaskUpsert('far-open');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });
    expect(usePlannerStore.getState().tasks).toHaveLength(0);

    view.unmount();
  });

  it('upserts far-future milestones outside the loaded task range and removes deleted ones', async () => {
    usePlannerStore.setState({ timelineInteractingUntil: 0 });
    // Already in the store, but the flush response won't return it → deleted remotely.
    usePlannerStore.getState().upsertMilestones([{
      id: 'milestone-gone',
      title: 'Deleted milestone',
      projectId: 'project-1',
      date: '2026-03-15',
      note: null,
      statusOverride: null,
      includeInWorkload: true,
    }]);

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      milestoneFlush: async () => ({
        data: [{
          id: 'milestone-far',
          workspace_id: workspaceOne,
          title: 'Far milestone',
          project_id: 'project-1',
          // Far outside rangeFor's March 2026 window: must be kept anyway.
          date: '2026-12-23',
          note: null,
          status_override: null,
          include_in_workload: true,
          updated_at: '2026-03-10T10:00:00.000Z',
        }],
        error: null,
      }),
    }));

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitMilestoneUpsert('milestone-far');
      supabaseMocks.emitMilestoneUpsert('milestone-gone');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(420);
    });

    expect(supabaseMocks.from).toHaveBeenCalledWith('milestones');
    expect(usePlannerStore.getState().milestones.map((milestone) => milestone.id)).toEqual(['milestone-far']);

    view.unmount();
  });

  it('does not run reconcile while flush is still in-flight', async () => {
    const flushDeferred = createDeferred<{ data: unknown[]; error: { message: string } | null }>();
    let reconcileStarted = false;

    usePlannerStore.setState({ timelineInteractingUntil: 0 });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskFlush: () => flushDeferred.promise,
      taskDelta: async () => {
        reconcileStarted = true;
        return emptyResult;
      },
      taskIds: async () => emptyResult,
      milestoneDelta: async () => emptyResult,
      milestoneIds: async () => emptyResult,
    }));

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitTaskUpsert('task-1');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });

    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(reconcileStarted).toBe(false);

    await act(async () => {
      flushDeferred.resolve({ data: [taskRowFor(workspaceOne)], error: null });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(reconcileStarted).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(INITIAL_RECONCILE_DELAY_MS);
    });

    expect(reconcileStarted).toBe(true);

    view.unmount();
  });

  it('resets fallback failure growth after successful reconcile', async () => {
    usePlannerStore.setState({ timelineInteractingUntil: 0 });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskDelta: async () => emptyResult,
      taskIds: async () => emptyResult,
      milestoneDelta: async () => emptyResult,
      milestoneIds: async () => emptyResult,
    }));

    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitStatus('CHANNEL_ERROR');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const firstFallbackDelay = setTimeoutSpy.mock.calls
      .map((call) => Number(call[1]))
      .find((delay) => delay >= 20_000);

    setTimeoutSpy.mockClear();

    act(() => {
      supabaseMocks.emitStatus('CHANNEL_ERROR');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const secondFallbackDelay = setTimeoutSpy.mock.calls
      .map((call) => Number(call[1]))
      .find((delay) => delay >= 20_000);

    expect(firstFallbackDelay).toBe(90_000);
    expect(secondFallbackDelay).toBe(90_000);

    randomSpy.mockRestore();
    setTimeoutSpy.mockRestore();
    view.unmount();
  });

  it('ignores stale flush results from previous lifecycle after workspace switch', async () => {
    const staleFlushDeferred = createDeferred<{ data: unknown[]; error: { message: string } | null }>();

    usePlannerStore.setState({ timelineInteractingUntil: 0 });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskFlush: (_ids, ctx) => {
        if (ctx.workspaceId === workspaceOne) {
          return staleFlushDeferred.promise;
        }
        return Promise.resolve({ data: [taskRowFor(workspaceTwo, 'task-2')], error: null });
      },
    }));

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitTaskUpsert('task-1');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });

    view.rerender(
      <LiveSyncProbe
        workspaceId={workspaceTwo}
        loadedRange={rangeFor(workspaceTwo)}
      />,
    );

    await act(async () => {
      staleFlushDeferred.resolve({ data: [taskRowFor(workspaceOne, 'task-1')], error: null });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(usePlannerStore.getState().tasks).toHaveLength(0);

    view.unmount();
  });

  it('refreshes task comment counts after task comment realtime events', async () => {
    usePlannerStore.setState({
      timelineInteractingUntil: 0,
      workspaceId: workspaceOne,
    });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock());
    supabaseMocks.rpc.mockResolvedValue({
      data: [{ task_id: 'task-1', comment_count: 2 }],
      error: null,
    });

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitTaskCommentUpsert('task-1');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });

    expect(usePlannerStore.getState().taskCommentCounts['task-1']).toBe(2);

    view.unmount();
  });

  it('rebuilds the channel and recovers when the tab/network returns after a disconnect', async () => {
    usePlannerStore.setState({ timelineInteractingUntil: 0 });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskDelta: async () => emptyResult,
      taskIds: async () => emptyResult,
      milestoneDelta: async () => emptyResult,
      milestoneIds: async () => emptyResult,
    }));

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    // Connection drops -> the hook marks sync as unhealthy.
    act(() => {
      supabaseMocks.emitStatus('CHANNEL_ERROR');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(usePlannerStore.getState().syncHealthy).toBe(false);

    supabaseMocks.channel.mockClear();
    supabaseMocks.removeChannel.mockClear();

    // Network returns -> the hook tears the stale channel down and rebuilds it
    // instead of waiting on the throttled internal reconnect timers.
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(supabaseMocks.removeChannel).toHaveBeenCalledTimes(1);
    expect(supabaseMocks.channel).toHaveBeenCalledTimes(1);

    // The fresh channel subscribes successfully -> the banner clears.
    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(usePlannerStore.getState().syncHealthy).toBe(true);

    view.unmount();
  });

  it('uses a single workspace-level delta query for task comments during reconcile', async () => {
    let taskCommentDeltaCallCount = 0;
    const visibleTaskIds = Array.from(
      { length: 100 },
      (_, index) => `task-${index}`,
    );

    usePlannerStore.setState({
      timelineInteractingUntil: 0,
      workspaceId: workspaceOne,
      tasks: visibleTaskIds.map((id) => ({
        id,
        startDate: '2026-03-10',
        endDate: '2026-03-11',
      })) as never,
    });

    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskDelta: async () => emptyResult,
      taskIds: async () => ({ data: visibleTaskIds.map((id) => ({ id })), error: null }),
      milestoneDelta: async () => emptyResult,
      milestoneIds: async () => emptyResult,
      taskCommentDelta: async () => {
        taskCommentDeltaCallCount += 1;
        return emptyResult;
      },
    }));

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(INITIAL_RECONCILE_DELAY_MS + 50);
    });

    expect(taskCommentDeltaCallCount).toBe(1);

    view.unmount();
  });

  it('reconciles the board scope: drops board tasks deleted remotely, keeps claimed ones', async () => {
    const farTask = (id: string) => ({
      id,
      startDate: '2027-01-10',
      endDate: '2027-01-11',
      statusId: 'status-open',
      assigneeIds: [],
      tagIds: [],
    });
    usePlannerStore.setState({
      timelineInteractingUntil: 0,
      workspaceId: workspaceOne,
      boardScope: {
        workspaceId: workspaceOne,
        openStatusIds: ['status-open'],
        recentlySince: '2026-03-01T00:00:00.000Z',
      },
      tasks: [farTask('board-kept'), farTask('board-gone')] as never,
    });
    boardRepoMocks.fetchTaskDeltaSince.mockResolvedValue({ data: [] });
    boardRepoMocks.fetchBoardTaskIds.mockResolvedValue({ data: ['board-kept'] });
    supabaseMocks.from.mockImplementation(createRealtimeFromMock());

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INITIAL_RECONCILE_DELAY_MS + 50);
    });

    expect(boardRepoMocks.fetchBoardTaskIds).toHaveBeenCalledTimes(1);
    expect(usePlannerStore.getState().tasks.map((task) => task.id)).toEqual(['board-kept']);

    view.unmount();
  });

  it('skips the board queries during reconcile when no board scope is claimed', async () => {
    usePlannerStore.setState({ timelineInteractingUntil: 0, workspaceId: workspaceOne });
    supabaseMocks.from.mockImplementation(createRealtimeFromMock());

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );

    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INITIAL_RECONCILE_DELAY_MS + 50);
    });

    expect(boardRepoMocks.fetchBoardTaskIds).not.toHaveBeenCalled();
    expect(boardRepoMocks.fetchTaskDeltaSince).not.toHaveBeenCalled();

    view.unmount();
  });

  it('runs one reconcile per return to the tab and skips quick switches while the channel is healthy', async () => {
    usePlannerStore.setState({ timelineInteractingUntil: 0, workspaceId: workspaceOne });
    let taskDeltaCalls = 0;
    supabaseMocks.from.mockImplementation(createRealtimeFromMock({
      taskDelta: async () => {
        taskDeltaCalls += 1;
        return emptyResult;
      },
      taskIds: async () => emptyResult,
      milestoneDelta: async () => emptyResult,
      milestoneIds: async () => emptyResult,
    }));

    const view = render(
      <LiveSyncProbe
        workspaceId={workspaceOne}
        loadedRange={rangeFor(workspaceOne)}
      />,
    );
    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });

    // One return to the tab = focus + visibilitychange + pageshow.
    const returnToTab = async () => {
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('pageshow'));
        await vi.advanceTimersByTimeAsync(10);
      });
    };

    // Right after the load the window is fresh: no reconcile.
    await returnToTab();
    expect(taskDeltaCalls).toBe(0);

    // The initial reconcile still runs on schedule.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INITIAL_RECONCILE_DELAY_MS + 50);
    });
    expect(taskDeltaCalls).toBe(1);

    // A minute later a return to the tab reconciles exactly once.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    await returnToTab();
    expect(taskDeltaCalls).toBe(2);

    // Switching back again a few seconds later is covered by realtime.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    await returnToTab();
    expect(taskDeltaCalls).toBe(2);

    // With the channel down every return reconciles (after the coalescing gap).
    act(() => {
      supabaseMocks.emitStatus('CHANNEL_ERROR');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_100);
    });
    const beforeUnhealthyReturn = taskDeltaCalls;
    await returnToTab();
    expect(taskDeltaCalls).toBe(beforeUnhealthyReturn + 1);

    view.unmount();
  });
});

// Row-level security answers someone who was removed from the workspace with
// empty lists and no error: on screen it looks as if everything was deleted.
describe('usePlannerLiveSync when the whole workspace comes back empty', () => {
  const task = (id: string) => ({
    id,
    startDate: '2026-03-10',
    endDate: '2026-03-11',
    statusId: 'status-open',
    assigneeIds: [],
    tagIds: [],
  });
  const membershipRow = (id: string, name: string) => ({
    workspace_id: id,
    role: 'editor',
    workspaces: {
      id,
      name,
      holiday_country: null,
      holiday_region: null,
      heatmap_enabled: false,
      heatmap_capacity_per_person: null,
      owner_id: 'someone-else',
      template_pending: false,
    },
  });

  const ownMembership = vi.fn<NonNullable<RealtimeHandlers['ownMembership']>>();
  const workspaceList = vi.fn<NonNullable<RealtimeHandlers['workspaceList']>>();
  const stillMember = async () => ({ data: [{ user_id: 'user-1' }], error: null });
  const notMember = async () => ({ data: [], error: null });

  // The page takes the workspace from the store, so a switch closes the sync.
  const PageProbe = ({ range = rangeFor(workspaceOne) }: { range?: ReturnType<typeof rangeFor> }) => {
    const workspaceId = useAuthStore((state) => state.currentWorkspaceId);
    usePlannerLiveSync(workspaceId, range);
    return null;
  };

  const show = (ids: string[]) => usePlannerStore.setState({ tasks: ids.map(task) as never });
  const taskIdsOnScreen = () => usePlannerStore.getState().tasks.map((item) => item.id);
  const answer = (handlers: RealtimeHandlers = {}) => {
    supabaseMocks.from.mockImplementation(createRealtimeFromMock({ ownMembership, workspaceList, ...handlers }));
  };
  const firstReconcile = async () => {
    act(() => {
      supabaseMocks.emitStatus('SUBSCRIBED');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INITIAL_RECONCILE_DELAY_MS + 50);
    });
  };
  const nextReconcile = async () => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(10);
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.localStorage.clear();
    supabaseMocks.rpc.mockResolvedValue({ data: null, error: null });
    supabaseMocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
    ownMembership.mockReset().mockImplementation(notMember);
    workspaceList.mockReset().mockResolvedValue({ data: [membershipRow(workspaceTwo, 'South')], error: null });
    answer();
    useAuthStore.setState({
      user: { id: 'user-1' } as never,
      superAdminLoading: false,
      isSuperAdmin: false,
      currentWorkspaceId: workspaceOne,
      workspaces: [{ id: workspaceOne, name: 'North' }, { id: workspaceTwo, name: 'South' }] as never,
    });
    usePlannerStore.getState().reset();
    usePlannerStore.setState({ timelineInteractingUntil: 0, workspaceId: workspaceOne });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    useAuthStore.setState({ user: null, currentWorkspaceId: null, workspaces: [] });
  });

  it('opens another workspace and says which one was lost when the person is no longer in it', async () => {
    show(['task-1', 'task-2']);
    let onScreenWhenSwitching: string[] = [];
    workspaceList.mockImplementation(async () => {
      onScreenWhenSwitching = taskIdsOnScreen();
      return { data: [membershipRow(workspaceTwo, 'South')], error: null };
    });
    const view = render(<PageProbe />);

    await firstReconcile();

    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(toastMock).toHaveBeenCalledTimes(1);
    expect(toastMock.mock.calls[0][0]).toContain('North');
    // The check goes first: nobody sees the tasks vanish before the switch.
    expect(onScreenWhenSwitching).toEqual(['task-1', 'task-2']);

    view.unmount();
  });

  it('stays and clears the screen when the person is still a member: everything was really deleted', async () => {
    ownMembership.mockImplementation(stillMember);
    show(['task-1']);
    const view = render(<PageProbe />);

    await firstReconcile();

    expect(taskIdsOnScreen()).toEqual([]);
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceOne);
    expect(workspaceList).not.toHaveBeenCalled();
    expect(toastMock).not.toHaveBeenCalled();

    view.unmount();
  });

  it('changes nothing when the check fails, and asks again on the next reconcile', async () => {
    ownMembership.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } });
    show(['task-1']);
    const view = render(<PageProbe />);

    await firstReconcile();

    expect(taskIdsOnScreen()).toEqual(['task-1']);
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceOne);
    expect(toastMock).not.toHaveBeenCalled();

    await nextReconcile();
    expect(ownMembership).toHaveBeenCalledTimes(2);
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(toastMock).toHaveBeenCalledTimes(1);

    view.unmount();
  });

  it('keeps the screen while the session is gone: such requests find nothing either', async () => {
    supabaseMocks.getSession.mockResolvedValue({ data: { session: null } });
    show(['task-1']);
    const view = render(<PageProbe />);

    await firstReconcile();

    expect(taskIdsOnScreen()).toEqual(['task-1']);
    expect(ownMembership).not.toHaveBeenCalled();
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceOne);

    view.unmount();
  });

  it('says nothing when the person left by themselves', async () => {
    show(['task-1']);
    const leaving = createDeferred<{ data: null; error: null }>();
    supabaseMocks.rpc.mockImplementation((name: string) => (
      name === 'leave_workspace' ? leaving.promise : Promise.resolve({ data: null, error: null })
    ));
    const view = render(<PageProbe />);
    void useAuthStore.getState().leaveWorkspace(workspaceOne);

    await firstReconcile();

    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(toastMock).not.toHaveBeenCalled();

    await act(async () => {
      leaving.resolve({ data: null, error: null });
    });
    expect(toastMock).not.toHaveBeenCalled();

    view.unmount();
  });

  it('does not ask while the workspace has rows', async () => {
    show(['task-1', 'task-2']);
    answer({ taskIds: async () => ({ data: [{ id: 'task-1' }], error: null }) });
    const view = render(<PageProbe />);

    await firstReconcile();
    await nextReconcile();

    expect(taskIdsOnScreen()).toEqual(['task-1']);
    expect(ownMembership).not.toHaveBeenCalled();

    view.unmount();
  });

  it('asks an empty workspace once, not on every reconcile, and again after it had rows', async () => {
    ownMembership.mockImplementation(stillMember);
    const view = render(<PageProbe />);

    await firstReconcile();
    await nextReconcile();
    await nextReconcile();
    expect(ownMembership).toHaveBeenCalledTimes(1);

    answer({ taskIds: async () => ({ data: [{ id: 'task-1' }], error: null }) });
    await nextReconcile();
    answer();
    await nextReconcile();
    expect(ownMembership).toHaveBeenCalledTimes(2);

    view.unmount();
  });

  it('asks again when rows were added to an empty workspace and vanished', async () => {
    ownMembership.mockImplementation(stillMember);
    const view = render(<PageProbe />);
    await firstReconcile();

    ownMembership.mockImplementation(notMember);
    show(['task-1']);
    await nextReconcile();

    expect(ownMembership).toHaveBeenCalledTimes(2);
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);

    view.unmount();
  });

  it('notices the removal even if scrolling the timeline had already loaded an empty window', async () => {
    const view = render(<PageProbe />);

    await firstReconcile();

    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(toastMock).toHaveBeenCalledTimes(1);

    view.unmount();
  });

  it('notices the removal in every loaded window, even after another one was really empty', async () => {
    ownMembership.mockImplementation(stillMember);
    const view = render(
      <PageProbe range={{ ...rangeFor(workspaceOne), start: '2030-01-01', end: '2030-12-31' }} />,
    );
    await firstReconcile();
    expect(ownMembership).toHaveBeenCalledTimes(1);

    // Removed, then scrolls back: the window with tasks now loads empty as well.
    ownMembership.mockImplementation(notMember);
    view.rerender(<PageProbe />);
    await firstReconcile();

    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(toastMock).toHaveBeenCalledTimes(1);

    view.unmount();
  });

  it('reads the lists again before clearing the screen: the first ones may have come without a session', async () => {
    ownMembership.mockImplementation(stillMember);
    show(['task-1', 'task-2']);
    let reads = 0;
    answer({
      taskIds: async () => {
        reads += 1;
        return { data: reads === 1 ? [] : [{ id: 'task-1' }, { id: 'task-2' }], error: null };
      },
    });
    const view = render(<PageProbe />);

    await firstReconcile();

    expect(reads).toBe(2);
    expect(taskIdsOnScreen()).toEqual(['task-1', 'task-2']);
    expect(ownMembership).toHaveBeenCalledTimes(1);

    view.unmount();
  });

  it('asks before a realtime event takes the last row off the screen', async () => {
    show(['task-1']);
    const view = render(<PageProbe />);

    act(() => {
      supabaseMocks.emitTaskUpsert('task-1');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });

    expect(ownMembership).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(toastMock).toHaveBeenCalledTimes(1);

    view.unmount();
  });

  it('notices that the workspace itself was deleted: its rows go one by one', async () => {
    show(['task-1', 'task-2']);
    const view = render(<PageProbe />);

    await act(async () => {
      supabaseMocks.emitTaskDelete('task-1');
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(ownMembership).not.toHaveBeenCalled();

    await act(async () => {
      supabaseMocks.emitTaskDelete('task-2');
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(ownMembership).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);

    view.unmount();
  });

  it('shares one check and one message when the window is reloaded while it runs', async () => {
    show(['task-1']);
    const check = createDeferred<{ data: Array<{ user_id: string }>; error: null }>();
    ownMembership.mockReturnValue(check.promise);
    const view = render(<PageProbe />);
    await firstReconcile();

    view.rerender(<PageProbe range={{ ...rangeFor(workspaceOne), end: '2026-04-30' }} />);
    await firstReconcile();
    expect(ownMembership).toHaveBeenCalledTimes(1);

    await act(async () => {
      check.resolve({ data: [], error: null });
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(useAuthStore.getState().currentWorkspaceId).toBe(workspaceTwo);
    expect(new Set(toastMock.mock.calls.map(([, options]) => (options as { id?: string }).id)).size).toBe(1);

    view.unmount();
  });
});

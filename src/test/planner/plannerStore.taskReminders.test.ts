import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoStore } from '@/features/demo/lib/demoDataStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';
import { fetchTasksByIds } from '@/infrastructure/planner/plannerLiveRepository';
import { TASK_CACHE_COLUMNS, TASK_LIST_COLUMNS, TASK_LIVE_COLUMNS } from '@/infrastructure/tasks/taskColumns';
import { recordTaskOwnEdits } from '@/shared/domain/taskOwnEdits';

vi.mock('@/shared/lib/supabaseClient', async () => {
  const { demoSupabaseClient } = await import('@/features/demo/lib/demoSupabaseClient');
  return { supabase: demoSupabaseClient };
});

const midnight = {
  reminderDaysBefore: 0,
  reminderTimeMinutes: 0,
  reminderTimeZone: 'Europe/Berlin',
};

const createTask = async () => {
  const task = await usePlannerStore.getState().addTask({
    title: 'Prepare the offer',
    projectId: null,
    assigneeIds: [],
    startDate: '2030-04-05',
    endDate: '2030-04-05',
    statusId: 'todo',
    typeId: 'work',
    priority: null,
    tagIds: [],
    description: null,
    repeatId: null,
    ...midnight,
  });
  if (!task) throw new Error('Task was not created');
  return task;
};

describe('task reminder persistence', () => {
  beforeEach(() => {
    demoStore.__reset();
    usePlannerStore.getState().reset();
    usePlannerStore.setState({ workspaceId: demoStore.workspaceId() });
  });

  // The demo client always returns whole rows even for a partial select.
  it('loads the full reminder in cache, live and list projections', () => {
    for (const columns of [TASK_CACHE_COLUMNS, TASK_LIVE_COLUMNS, TASK_LIST_COLUMNS]) {
      expect(columns.split(',')).toEqual(expect.arrayContaining([
        'reminder_days_before', 'reminder_time_minutes', 'reminder_time_zone',
      ]));
    }
  });

  it('preserves midnight when creating, duplicating and repeating a task', async () => {
    const task = await createTask();
    expect(task).toMatchObject(midnight);

    const store = usePlannerStore.getState();
    await store.duplicateTask(task.id);
    expect(await store.createRepeats(task.id, {
      frequency: 'weekly', ends: 'after', count: 2,
    })).toEqual({ created: 2 });

    const tasks = usePlannerStore.getState().tasks;
    expect(tasks).toHaveLength(4);
    expect(tasks.filter((entry) => entry.repeatId)).toHaveLength(3);
    for (const entry of tasks) expect(entry).toMatchObject(midnight);
  });

  it('reloads a changed time and restores midnight on discard', async () => {
    const task = await createTask();
    const change = { reminderTimeMinutes: 14 * 60 + 5 };
    const edits = recordTaskOwnEdits({}, task, change);
    const store = usePlannerStore.getState();
    await store.updateTask(task.id, change);
    const reload = () => fetchTasksByIds(demoStore.workspaceId(), [task.id]);
    expect(await reload()).toMatchObject({ data: [{ ...midnight, ...change }] });

    await store.revertTaskOwnEdits(task.id, edits);
    expect(await reload()).toMatchObject({ data: [midnight] });
  });

  it('applies a new time to following repeats and clears all fields when disabled', async () => {
    const task = await createTask();
    const store = usePlannerStore.getState();
    await store.createRepeats(task.id, { frequency: 'weekly', ends: 'after', count: 2 });
    const second = usePlannerStore.getState().tasks[1];
    const evening = { ...midnight, reminderTimeMinutes: 18 * 60 + 10 };
    await store.updateTask(second.id, evening, 'following');
    expect(usePlannerStore.getState().tasks).toMatchObject([midnight, evening, evening]);

    const disabled = { reminderDaysBefore: null, reminderTimeMinutes: null, reminderTimeZone: null };
    await store.updateTask(second.id, disabled, 'all');
    expect(usePlannerStore.getState().tasks).toMatchObject([disabled, disabled, disabled]);
  });
});

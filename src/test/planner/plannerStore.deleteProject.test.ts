import { describe, expect, it, vi } from 'vitest';
import { createProjectActions } from '@/features/planner/store/plannerStore.projectActions';

vi.mock('@/shared/lib/supabaseClient', () => {
  const query = {
    delete: () => query,
    eq: () => query,
    then: (done: (result: { error: null }) => unknown) => Promise.resolve({ error: null }).then(done),
  };
  return { supabase: { from: () => query } };
});

/**
 * The database deletes a project's milestones, notes and team list with it
 * (ON DELETE CASCADE in 0003, 0082, 0084). The screens must not go on showing
 * them until the page is reloaded.
 */
describe('deleteProject', () => {
  it('drops everything the database deletes with the project and keeps its tasks', async () => {
    const mine = { projectId: 'p1' };
    const other = { projectId: 'p2' };
    let state: Record<string, unknown> = {
      workspaceId: 'ws-1',
      projects: [{ id: 'p1' }, { id: 'p2' }],
      tasks: [{ id: 't1', ...mine }, { id: 't2', ...other }],
      milestones: [{ id: 'm1', ...mine }, { id: 'm2', ...other }],
      projectMembers: [{ id: 'pm1', ...mine }, { id: 'pm2', ...other }],
      projectActivity: [{ id: 'n1', ...mine }, { id: 'n2', ...other }],
      trackedProjectIds: ['p1', 'p2'],
      filters: { projectIds: ['p1', 'p2'] },
    };
    const set = (patch: (current: typeof state) => typeof state) => { state = { ...state, ...patch(state) }; };
    // The factory is typed against the whole store; this test touches a sliver of it.
    const actions = createProjectActions(set as never, (() => state) as never);

    expect((await actions.deleteProject('p1')).error).toBeUndefined();

    const ids = (key: string) => (state[key] as { id: string }[]).map((row) => row.id);
    expect(ids('projects')).toEqual(['p2']);
    expect(ids('milestones')).toEqual(['m2']);
    expect(ids('projectMembers')).toEqual(['pm2']);
    expect(ids('projectActivity')).toEqual(['n2']);
    expect(state.tasks).toEqual([{ id: 't1', projectId: null }, { id: 't2', projectId: 'p2' }]);
  });
});

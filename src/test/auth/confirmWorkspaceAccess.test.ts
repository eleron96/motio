import { beforeEach, describe, expect, it, vi } from 'vitest';

// Row-level security answers a person who was removed from a workspace with
// empty lists and no error. The store tells that apart from an empty workspace
// by the person's own membership row, and only a definite answer counts.

type Answer = { data: unknown; error: { message: string } | null };

const db = vi.hoisted(() => ({
  /** The person's own row in the open workspace. */
  membership: vi.fn(),
  /** The list fetchWorkspaces loads. */
  list: vi.fn(),
  getSession: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/shared/lib/supabaseClient', () => {
  const query = (table: string) => {
    if (table !== 'workspace_members') throw new Error(`Unexpected table: ${table}`);
    const filters: Record<string, unknown> = {};
    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => {
        filters[column] = value;
        return builder;
      },
      then: (...args: Parameters<Promise<Answer>['then']>) => (
        ('workspace_id' in filters ? db.membership(filters) : db.list(filters)) as Promise<Answer>
      ).then(...args),
    };
    return builder;
  };
  return { supabase: { from: query, rpc: db.rpc, auth: { getSession: db.getSession } } };
});

import { useAuthStore } from '@/features/auth/store/authStore';

const workspaceRow = (id: string, name: string) => ({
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

const rows = (data: unknown): Promise<Answer> => Promise.resolve({ data, error: null });
const failure = (message: string): Promise<Answer> => Promise.resolve({ data: null, error: { message } });

const confirm = () => useAuthStore.getState().confirmWorkspaceAccess('north');
const currentId = () => useAuthStore.getState().currentWorkspaceId;

describe('confirmWorkspaceAccess', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    db.membership.mockReset().mockImplementation(() => rows([]));
    db.list.mockReset().mockImplementation(() => rows([workspaceRow('north', 'North'), workspaceRow('south', 'South')]));
    db.getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
    db.rpc.mockReset().mockResolvedValue({ data: null, error: null });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    useAuthStore.setState({ user: { id: 'user-1' } as never, superAdminLoading: false, isSuperAdmin: false });
    await useAuthStore.getState().fetchWorkspaces();
    useAuthStore.getState().setCurrentWorkspaceId('north');
    db.list.mockClear().mockImplementation(() => rows([workspaceRow('south', 'South')]));
  });

  it('opens another workspace and names the lost one when the own row is gone', async () => {
    await expect(confirm()).resolves.toEqual({ status: 'removed', lostWorkspaceName: 'North' });

    expect(db.membership).toHaveBeenCalledWith({ workspace_id: 'north', user_id: 'user-1' });
    expect(currentId()).toBe('south');
  });

  it('leaves everything as is while the own row is there', async () => {
    db.membership.mockImplementation(() => rows([{ user_id: 'user-1' }]));

    await expect(confirm()).resolves.toEqual({ status: 'member' });

    expect(db.list).not.toHaveBeenCalled();
    expect(currentId()).toBe('north');
  });

  it.each([
    ['a failed request', () => db.membership.mockImplementation(() => failure('Failed to fetch'))],
    ['a response without a list', () => db.membership.mockImplementation(() => rows(null))],
    // Without a session the request goes out anonymously and finds no rows at all.
    ['an expired session', () => db.getSession.mockResolvedValue({ data: { session: null } })],
    ['a session of someone else', () => db.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } })],
    ['a session that can not be read', () => db.getSession.mockRejectedValue(new Error('lock timeout'))],
  ])('does not take %s for a removal', async (_name, arrange) => {
    arrange();

    await expect(confirm()).resolves.toEqual({ status: 'unknown' });

    expect(db.list).not.toHaveBeenCalled();
    expect(currentId()).toBe('north');
  });

  it('gives no verdict while the workspace list can not be reloaded', async () => {
    db.list.mockImplementation(() => failure('Failed to fetch'));

    await expect(confirm()).resolves.toEqual({ status: 'unknown' });
    expect(currentId()).toBe('north');
  });

  it('asks once while an answer is on its way', async () => {
    await Promise.all([confirm(), confirm()]);
    expect(db.membership).toHaveBeenCalledTimes(1);
  });

  it('has nothing to tell a person who leaves the workspace themselves', async () => {
    let finishLeaving: (answer: Answer) => void = () => {};
    db.rpc.mockReturnValue(new Promise<Answer>((resolve) => { finishLeaving = resolve; }));
    const leaving = useAuthStore.getState().leaveWorkspace('north');

    // The database has let them go, the answer to the client is still on its way.
    await expect(confirm()).resolves.toEqual({ status: 'removed', lostWorkspaceName: null });

    finishLeaving({ data: null, error: null });
    await leaving;
    expect(currentId()).toBe('south');
  });

  it('stays quiet after leaving even if the list did not reload at once', async () => {
    db.list.mockImplementationOnce(() => failure('Failed to fetch'));
    await useAuthStore.getState().leaveWorkspace('north');
    expect(currentId()).toBe('north');

    await expect(confirm()).resolves.toEqual({ status: 'removed', lostWorkspaceName: null });
    expect(currentId()).toBe('south');
  });

  it('speaks up when leaving was refused and the person is removed later', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: 'SOLE_ADMIN_MUST_PROMOTE_FIRST' } });
    await useAuthStore.getState().leaveWorkspace('north');

    await expect(confirm()).resolves.toEqual({ status: 'removed', lostWorkspaceName: 'North' });
  });

  it('stays quiet when the person deleted the workspace while it was being checked', async () => {
    let answer: (value: Answer) => void = () => {};
    db.membership.mockReturnValue(new Promise<Answer>((resolve) => { answer = resolve; }));
    const checking = confirm();

    await useAuthStore.getState().deleteWorkspace('north');
    db.list.mockClear();
    answer({ data: [], error: null });

    await expect(checking).resolves.toEqual({ status: 'removed', lostWorkspaceName: null });
    expect(db.list).not.toHaveBeenCalled();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A new workspace gets the holidays of the country its creator is in; a
// workspace that already existed is never touched.

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  rpc: vi.fn(),
  update: vi.fn(),
  updateFilters: [] as Array<[string, string]>,
  updateError: null as { message: string } | null,
  timeZone: 'Europe/Paris' as string | null,
}));

vi.mock('@/shared/lib/timeZone', () => ({ getBrowserTimeZone: () => mocks.timeZone }));

vi.mock('@/shared/lib/supabaseClient', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: () => ({
      select: () => ({ eq: async () => ({ data: mocks.rows, error: null }) }),
      update: (values: unknown) => {
        mocks.update(values);
        const query = {
          eq: (column: string, value: string) => {
            mocks.updateFilters.push([column, value]);
            return query;
          },
          then: (resolve: (result: unknown) => void) => resolve({ error: mocks.updateError }),
        };
        return query;
      },
    }),
  },
}));

import { useAuthStore } from '@/features/auth/store/authStore';

const row = (id: string, ownerId = 'u1') => ({
  workspace_id: id,
  role: 'admin',
  workspaces: { id, name: id, holiday_country: 'RU', holiday_region: null, owner_id: ownerId },
});

describe('holiday country of a new workspace', () => {
  beforeEach(() => {
    mocks.rows = [];
    mocks.updateFilters = [];
    mocks.updateError = null;
    mocks.timeZone = 'Europe/Paris';
    mocks.update.mockReset();
    mocks.rpc.mockReset().mockImplementation(async () => {
      mocks.rows = [...mocks.rows, row('ws-new')];
      return { data: 'ws-new', error: null };
    });
    useAuthStore.setState({
      user: { id: 'u1' } as never,
      workspaces: [],
      workspacesLoaded: false,
      isSuperAdmin: false,
      superAdminLoading: false,
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('is set on the very first workspace', async () => {
    await useAuthStore.getState().fetchWorkspaces();

    expect(mocks.update.mock.calls).toEqual([[{ holiday_country: 'FR', holiday_region: null }]]);
    expect(mocks.updateFilters).toEqual([['id', 'ws-new'], ['owner_id', 'u1']]);
  });

  it('is set on a workspace created by hand, and on that one only', async () => {
    mocks.rows = [row('ws-old')];

    await useAuthStore.getState().createWorkspace('Studio', 'own');

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.updateFilters[0]).toEqual(['id', 'ws-new']);
    expect(useAuthStore.getState().currentWorkspaceId).toBe('ws-new');
  });

  it('is left alone when the person already has workspaces', async () => {
    mocks.rows = [row('ws-old')];

    await useAuthStore.getState().fetchWorkspaces();

    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([[null], ['UTC'], ['Etc/GMT-3']])('stays the default when the time zone is %j', async (timeZone) => {
    mocks.timeZone = timeZone;

    await useAuthStore.getState().createWorkspace('Studio', 'own');

    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('does not get in the way of the workspace when it cannot be saved', async () => {
    mocks.updateError = { message: 'boom' };
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await useAuthStore.getState().createWorkspace('Studio', 'own');

    expect(result).toEqual({});
    expect(useAuthStore.getState().currentWorkspaceId).toBe('ws-new');
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ action: 'setHolidayCountryFromTimeZone', message: 'boom' }));
  });
});

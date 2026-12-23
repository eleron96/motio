import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoSupabaseClient } from '@/features/demo/lib/demoSupabaseClient';
import { demoStore } from '@/features/demo/lib/demoDataStore';
import { fetchIsWorkspaceMember } from '@/infrastructure/workspace/workspaceMembershipRepository';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, idx) => acc + str + (values[idx] ?? ''), ''),
}));

vi.mock('@/shared/lib/supabaseClient', async () => ({
  supabase: (await import('@/features/demo/lib/demoSupabaseClient')).demoSupabaseClient,
}));

// The visitor of /demo may delete everything there; nobody takes the sample
// workspace away from them, so the sync must find them still in it.
describe('membership in the demo workspace', () => {
  beforeEach(() => {
    demoStore.__reset();
  });

  it('is there even when all tasks and milestones are deleted', async () => {
    const workspaceId = demoStore.workspaceId();
    await demoSupabaseClient.from('tasks').delete().eq('workspace_id', workspaceId);
    await demoSupabaseClient.from('milestones').delete().eq('workspace_id', workspaceId);

    await expect(fetchIsWorkspaceMember(workspaceId, demoStore.user().id)).resolves.toEqual({ data: true });
  });
});

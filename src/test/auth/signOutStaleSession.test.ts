import { beforeEach, describe, expect, it, vi } from 'vitest';

const { signOut, forgetPersistedSession, endSignInPageSessions } = vi.hoisted(() => ({
  signOut: vi.fn(),
  forgetPersistedSession: vi.fn(),
  endSignInPageSessions: vi.fn(),
}));

vi.mock('@/shared/lib/supabaseClient', () => ({
  supabase: { auth: { signOut } },
  forgetPersistedSession,
}));

vi.mock('@/infrastructure/auth/authSession', () => ({ endSignInPageSessions }));

import { AUTH_SESSION_SYNC_STORAGE_KEY } from '@/features/auth/lib/authSessionSync';
import { hasRecentSignOut } from '@/features/auth/lib/recentSignOut';
import { useAuthStore } from '@/features/auth/store/authStore';

const leave = vi.fn();

beforeEach(() => {
  signOut.mockReset().mockResolvedValue({ error: null });
  forgetPersistedSession.mockReset();
  endSignInPageSessions.mockReset().mockResolvedValue({});
  leave.mockReset();
  window.localStorage.clear();
  vi.stubGlobal('location', { ...window.location, replace: leave });
  useAuthStore.setState({ user: { id: 'user-1' } as never, signOutRedirectInProgress: false });
});

const otherTabsWereTold = () => (
  (window.localStorage.getItem(AUTH_SESSION_SYNC_STORAGE_KEY) ?? '').includes('signed-out')
);

describe('signOut', () => {
  it('ends the sign-in of this browser only', async () => {
    await useAuthStore.getState().signOut();

    expect(signOut.mock.calls).toEqual([[{ scope: 'local' }]]);
    expect(endSignInPageSessions).not.toHaveBeenCalled();
    expect(forgetPersistedSession).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('has the other tabs follow and the next sign-in ask for the password', async () => {
    await useAuthStore.getState().signOut();

    expect(otherTabsWereTold()).toBe(true);
    expect(hasRecentSignOut()).toBe(true);
  });

  it.each([
    ['the auth server no longer knows the session', () => signOut.mockResolvedValue({ error: { message: 'Auth session missing!' } })],
    ['the request itself throws', () => signOut.mockRejectedValue(new Error('offline'))],
  ])('drops the stored session when %s', async (_name, arrange) => {
    arrange();

    await useAuthStore.getState().signOut();

    expect(forgetPersistedSession).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().user).toBeNull();
    expect(leave).toHaveBeenCalledTimes(1);
  });
});

describe('signOutEverywhere', () => {
  // The other way round, another browser would be let back in by the sign-in
  // page the moment its session was ended.
  it('ends the sign-in page sessions first, then every session of Motio', async () => {
    const order: string[] = [];
    endSignInPageSessions.mockImplementation(async () => { order.push('sign-in page'); return {}; });
    signOut.mockImplementation(async ({ scope }: { scope: string }) => { order.push(scope); return { error: null }; });

    const result = await useAuthStore.getState().signOutEverywhere();

    expect(result).toEqual({});
    expect(order).toEqual(['sign-in page', 'global']);
    expect(useAuthStore.getState().user).toBeNull();
    expect(otherTabsWereTold()).toBe(true);
    expect(hasRecentSignOut()).toBe(true);
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the sign-in page does not answer', () => endSignInPageSessions.mockResolvedValue({ error: 'boom' })],
    ['the auth server refuses', () => signOut.mockResolvedValue({ error: new Error('boom') })],
    ['the network is gone', () => signOut.mockRejectedValue(new Error('boom'))],
  ])('leaves the person signed in and says so when %s', async (_name, arrange) => {
    arrange();

    const result = await useAuthStore.getState().signOutEverywhere();

    expect(result).toEqual({ error: 'boom' });
    expect(useAuthStore.getState().user).not.toBeNull();
    expect(useAuthStore.getState().signOutRedirectInProgress).toBe(false);
    expect(otherTabsWereTold()).toBe(false);
    expect(hasRecentSignOut()).toBe(false);
    expect(leave).not.toHaveBeenCalled();
  });
});

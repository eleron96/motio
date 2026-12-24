import { describe, expect, it, vi } from 'vitest';
import { endSignInSessions, type SignInSessionsDeps } from '../../../infra/supabase/functions/_shared/signInSessions';

const makeDeps = (overrides: Partial<SignInSessionsDeps> = {}): SignInSessionsDeps => ({
  findAccountId: vi.fn(async () => ({ accountId: 'account-1' })),
  logOutAccount: vi.fn(async () => new Response(null, { status: 204 })),
  describeFailure: vi.fn(async () => 'HTTP 500'),
  ...overrides,
});

describe('ending the sign-in page sessions of one person', () => {
  it('ends the sessions of the account that belongs to the caller', async () => {
    const deps = makeDeps();

    expect(await endSignInSessions(deps, 'user-1')).toEqual({ ok: true });
    expect(deps.findAccountId).toHaveBeenCalledWith('user-1');
    expect(deps.logOutAccount).toHaveBeenCalledWith('account-1');
  });

  it('has nothing to end when the person has no account there', async () => {
    const deps = makeDeps({ findAccountId: async () => ({ accountId: null }) });

    expect(await endSignInSessions(deps, 'user-1')).toEqual({ ok: true });
    expect(deps.logOutAccount).not.toHaveBeenCalled();
  });

  it('treats an account that is already gone as done', async () => {
    const deps = makeDeps({ logOutAccount: async () => new Response(null, { status: 404 }) });

    expect(await endSignInSessions(deps, 'user-1')).toEqual({ ok: true });
  });

  it.each([
    ['the account cannot be read', { findAccountId: async () => ({ error: 'db down' }) }, 'db down'],
    ['the sign-in page refuses', { logOutAccount: async () => new Response(null, { status: 500 }) }, 'HTTP 500'],
  ])('reports a failure when %s', async (_name, overrides, message) => {
    expect(await endSignInSessions(makeDeps(overrides), 'user-1')).toEqual({ error: message });
  });
});

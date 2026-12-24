import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRecentSignOut,
  hasRecentSignOut,
  markRecentSignOut,
} from '@/features/auth/lib/recentSignOut';

describe('recent sign out marker', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('is absent until someone signs out', () => {
    expect(hasRecentSignOut()).toBe(false);
  });

  // A new tab, hours later: the sign-in page may still remember the person.
  it('holds for the whole browser until the next sign-in', () => {
    markRecentSignOut();
    window.sessionStorage.clear();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 24 * 60 * 60 * 1000);

    expect(hasRecentSignOut()).toBe(true);
    expect(hasRecentSignOut()).toBe(true);

    clearRecentSignOut();
    expect(hasRecentSignOut()).toBe(false);
  });

  it('does not stop the sign-out when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });

    expect(() => markRecentSignOut()).not.toThrow();
  });
});

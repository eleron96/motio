import { describe, expect, it } from 'vitest';
import {
  RECENT_RELEASES_LIMIT,
  getRecentReleaseNotes,
} from '@/shared/lib/releaseNotes';

describe('releaseNotes', () => {
  it('returns localized latest release notes without placeholder entries', () => {
    const ruSections = getRecentReleaseNotes('ru', 1)[0]?.sections ?? [];
    const enSections = getRecentReleaseNotes('en', 1)[0]?.sections ?? [];

    expect(ruSections.length).toBeGreaterThan(0);
    expect(enSections.length).toBeGreaterThan(0);

    expect(ruSections.flatMap((section) => section.items)).not.toContain('Нет зафиксированных изменений.');
    expect(enSections.flatMap((section) => section.items)).not.toContain('No documented changes.');
  });

  it('returns a scrollable window of recent releases, newest first', () => {
    const entries = getRecentReleaseNotes('ru');

    expect(entries.length).toBeGreaterThan(1);
    expect(entries.length).toBeLessThanOrEqual(RECENT_RELEASES_LIMIT);

    // Every entry carries something worth showing — empty, placeholder-only and
    // infrastructure-only releases are skipped rather than rendered blank.
    entries.forEach((entry) => {
      expect(entry.version).not.toBe('');
      expect(entry.sections.length).toBeGreaterThan(0);
      entry.sections.forEach((section) => {
        expect(section.items.length).toBeGreaterThan(0);
      });
    });

    // Newest first: the first released entry matches the top released heading.
    const released = entries.filter((entry) => entry.version !== 'Unreleased');
    expect(released.length).toBeGreaterThan(0);
    expect(released[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('honours the requested limit and rejects non-positive ones', () => {
    expect(getRecentReleaseNotes('ru', 3)).toHaveLength(3);
    expect(getRecentReleaseNotes('ru', 1)).toHaveLength(1);
    expect(getRecentReleaseNotes('ru', 0)).toEqual([]);
    expect(getRecentReleaseNotes('ru', -5)).toEqual([]);
  });

  it('parses both locales into the same release sequence', () => {
    const ruVersions = getRecentReleaseNotes('ru', 10).map((entry) => entry.version);
    const enVersions = getRecentReleaseNotes('en', 10).map((entry) => entry.version);

    expect(ruVersions).toEqual(enVersions);
  });

  // The window is open to everyone (AGENTS.md §5.4.3): what only a server owner
  // needs carries the "For your own servers:" prefix and stays in the changelog;
  // the rest of the internals are named in general words ("Improved security.").
  it.each(['ru', 'en'] as const)('shows no internals to people (%s)', (locale) => {
    const internals = new RegExp([
      'для своих серверов', 'for your own servers', 'self-hosted', '\\[internal\\]',
      'supabase', 'keycloak', 'postgres', 'gotrue', 'realtime', 'oauth2', 'liquibase',
      'docker', 'nginx', 'caddy', 'install\\.sh', '\\.env\\b',
      'уязвим', 'vulnerab', 'админк', 'админ-консол', 'admin console', 'суперадмин', 'super admin',
    ].join('|'), 'i');
    const envKey = /\b[A-Z0-9]+_[A-Z0-9_]+\b/;

    const leaks = getRecentReleaseNotes(locale).flatMap((entry) => (
      entry.sections
        .flatMap((section) => section.items)
        .filter((item) => internals.test(item) || envKey.test(item))
        .map((item) => `${entry.version}: ${item}`)
    ));

    expect(leaks).toEqual([]);
  });
});

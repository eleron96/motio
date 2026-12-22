import { describe, expect, it } from 'vitest';
import { comparePeopleByName, getPersonMonogram } from '@/shared/domain/personName';

describe('getPersonMonogram', () => {
  it('builds two-letter initials from multi-word names', () => {
    expect(getPersonMonogram('Иван Петров')).toBe('ИП');
  });

  it('builds initials from email-like labels', () => {
    expect(getPersonMonogram('very.long.person@example.com')).toBe('VL');
  });

  it('falls back to a single leading character for one-word labels', () => {
    expect(getPersonMonogram('Madonna')).toBe('M');
  });

  it('uses fallback for empty values', () => {
    expect(getPersonMonogram('', 'U')).toBe('U');
  });
});

describe('comparePeopleByName', () => {
  const sorted = (people: Array<{ id: string; name: string }>) => (
    [...people].sort(comparePeopleByName).map((person) => person.id)
  );

  it('orders by name and does not trip over stray spaces', () => {
    expect(sorted([{ id: '1', name: ' Вера' }, { id: '2', name: 'Анна' }, { id: '3', name: 'Борис' }]))
      .toEqual(['2', '3', '1']);
  });

  it('keeps namesakes in one order whatever order they arrive in', () => {
    const first = { id: 'a', name: 'Анна' };
    const second = { id: 'b', name: 'Анна' };
    expect(sorted([first, second])).toEqual(['a', 'b']);
    expect(sorted([second, first])).toEqual(['a', 'b']);
  });
});

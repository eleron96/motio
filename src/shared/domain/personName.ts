const normalizeWhitespace = (value: string | null | undefined) => (
  value?.trim().replace(/\s+/g, ' ') ?? ''
);

const getLeadingLetter = (value: string) => (
  Array.from(value).find((char) => /\p{L}|\p{N}/u.test(char))?.toUpperCase() ?? ''
);

/**
 * The one order people are listed in: by name, and namesakes always the same
 * way round (the server returns rows in no particular order).
 */
export const comparePeopleByName = (
  left: { id: string; name: string },
  right: { id: string; name: string },
) => (
  normalizeWhitespace(left.name).localeCompare(normalizeWhitespace(right.name))
  || left.id.localeCompare(right.id)
);

export const getPersonMonogram = (
  value: string | null | undefined,
  fallback = '?',
) => {
  const normalized = normalizeWhitespace(value);
  if (!normalized) return fallback;

  const compactSource = normalized.split('@')[0] ?? normalized;
  const parts = compactSource.split(/[\s._-]+/).filter(Boolean);

  const initials = parts
    .slice(0, 2)
    .map(getLeadingLetter)
    .filter(Boolean)
    .join('');

  if (initials) {
    return initials;
  }

  return getLeadingLetter(compactSource) || fallback;
};

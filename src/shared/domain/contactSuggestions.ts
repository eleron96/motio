export interface ContactDetails {
  name: string;
  company: string | null;
  role: string | null;
  tag: string | null;
  email: string | null;
  phone: string | null;
}

export type ContactValueField = Exclude<keyof ContactDetails, 'name'>;

export const MIN_CONTACT_QUERY_LENGTH = 2;

export const normalizedPhone = (value: string | null | undefined): string => (value ?? '').replace(/[^\d+]/g, '');

/** Keep the original spelling and formatting of the first occurrence of each value. */
export const matchContactValues = (
  contacts: readonly ContactDetails[],
  field: ContactValueField,
  query: string,
  limit: number,
): string[] => {
  const normalize = field === 'phone' ? normalizedPhone : (text: string) => text.toLowerCase();
  const needle = normalize(query.trim());
  if (needle.length < MIN_CONTACT_QUERY_LENGTH || limit <= 0) return [];

  const matches = new Map<string, string>();
  for (const contact of contacts) {
    const value = contact[field]?.trim();
    if (!value) continue;
    const key = normalize(value);
    if (!key.includes(needle) || matches.has(key)) continue;
    matches.set(key, value);
    if (matches.size === limit) break;
  }
  return Array.from(matches.values());
};

import type { CustomerContact, ProjectMember } from '@/features/planner/types/planner';
import { normalizedPhone, type ContactDetails } from '@/shared/domain/contactSuggestions';

/** One suggestion per identity, ranked by the number of times it was used. */
export interface KnownPerson extends ContactDetails {
  usageCount: number;
}

const normalized = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase();

const cleaned = (value: string | null | undefined): string | null => {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
};

/**
 * Strict identity key: name + email + phone must all match for two rows to
 * collapse into one suggestion. Deliberately strict — merging on name or email
 * alone would fuse two different people who happen to share a name or a shared
 * `info@` mailbox, which is worse than showing a near-duplicate suggestion.
 */
export const personKey = (person: { name: string; email: string | null; phone: string | null }): string => (
  `${normalized(person.name)} ${normalized(person.email)} ${normalizedPhone(person.phone)}`
);

/**
 * Keep every contact's original values for single-field suggestions. The same
 * person can have different roles or tags on different projects.
 */
export const collectContactRows = (
  customerContacts: readonly CustomerContact[],
  projectMembers: readonly ProjectMember[],
): ContactDetails[] => {
  const rows: ContactDetails[] = [];
  for (const contact of customerContacts) {
    const name = cleaned(contact.name);
    if (!name) continue;
    rows.push({
      name,
      role: cleaned(contact.role),
      company: cleaned(contact.company),
      tag: cleaned(contact.tag),
      email: cleaned(contact.email),
      phone: cleaned(contact.phone),
    });
  }

  for (const member of projectMembers) {
    if (member.assigneeId) continue;
    const name = cleaned(member.externalName);
    if (!name) continue;
    rows.push({
      name,
      role: cleaned(member.role),
      company: cleaned(member.externalCompany),
      tag: cleaned(member.tag),
      email: cleaned(member.externalEmail),
      phone: cleaned(member.externalPhone),
    });
  }
  return rows;
};

/** Only the full-name field reuses a person and applies the legacy firm-in-tag fallback. */
export const mergeKnownPeople = (rows: readonly ContactDetails[]): KnownPerson[] => {
  const byKey = new Map<string, KnownPerson>();
  for (const row of rows) {
    const key = personKey(row);
    const company = row.company ?? row.tag;
    const tag = row.company ? row.tag : null;
    const existing = byKey.get(key);
    if (existing) {
      existing.usageCount += 1;
      existing.role ??= row.role;
      existing.company ??= company;
      existing.tag ??= tag;
      existing.email ??= row.email;
      existing.phone ??= row.phone;
    } else {
      byKey.set(key, { ...row, company, tag, usageCount: 1 });
    }
  }

  return Array.from(byKey.values()).sort((a, b) => (
    b.usageCount - a.usageCount || a.name.localeCompare(b.name)
  ));
};

/** The full-name field also finds people by company, tag, role or email. */
export const matchKnownPeople = (
  people: readonly KnownPerson[],
  query: string,
): KnownPerson[] => {
  const q = query.trim().toLowerCase();
  if (!q) return people.slice();
  return people.filter((person) => (
    person.name.toLowerCase().includes(q)
    || (person.company?.toLowerCase().includes(q) ?? false)
    || (person.tag?.toLowerCase().includes(q) ?? false)
    || (person.role?.toLowerCase().includes(q) ?? false)
    || (person.email?.toLowerCase().includes(q) ?? false)
  ));
};

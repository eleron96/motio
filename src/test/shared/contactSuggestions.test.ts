import { describe, expect, it } from 'vitest';
import { matchContactValues, type ContactDetails } from '@/shared/domain/contactSuggestions';

const contact: ContactDetails = {
  name: 'Анна', company: ' Север ', role: 'Инженер', tag: 'Сети',
  email: 'info@north.example', phone: '+7 (123) 456-78-90',
};

describe('matchContactValues', () => {
  it('looks only at the requested field and counts distinct values towards the limit', () => {
    const rows = [
      { ...contact, company: null }, { ...contact, company: ' ' },
      contact, { ...contact, company: 'СЕВЕР' }, { ...contact, company: 'Посейдон' },
      { ...contact, company: 'Северный ветер' },
    ];
    expect(matchContactValues(rows, 'company', ' се ', 2)).toEqual(['Север', 'Посейдон']);
    expect(matchContactValues(rows, 'tag', 'се', 6)).toEqual(['Сети']);
    expect(matchContactValues(rows, 'role', 'се', 6)).toEqual([]);
    expect(matchContactValues(rows, 'email', 'анна', 6)).toEqual([]);
  });

  it('ignores phone formatting when matching and deduplicating, keeping the original format', () => {
    const rows = [contact, { ...contact, name: 'Вера', phone: '+71234567890' }];
    expect(matchContactValues(rows, 'phone', '23-45', 6)).toEqual([contact.phone]);
    expect(matchContactValues(rows, 'phone', '()', 6)).toEqual([]);
  });

  it('requires at least two characters', () => {
    expect(matchContactValues([contact], 'company', ' с ', 6)).toEqual([]);
    expect(matchContactValues([contact], 'tag', '', 6)).toEqual([]);
  });
});

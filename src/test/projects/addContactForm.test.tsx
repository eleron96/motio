import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

import { AddContactForm } from '@/features/projects/components/projectCard/AddContactForm';
import type { KnownPerson } from '@/features/projects/lib/knownPeople';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));

const people: KnownPerson[] = [
  { name: 'Анна Смирнова', role: 'Архитектор', company: 'СтройГрупп', tag: 'АР', email: 'anna@stroy.example', phone: '+7900', usageCount: 3 },
];

beforeEach(() => cleanup());

describe('AddContactForm — people suggestions', () => {
  it('picking a suggestion fills the other fields and submit carries them', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(<AddContactForm onSave={onSave} onCancel={vi.fn()} people={people} />);

    const nameInput = screen.getByPlaceholderText('Full name');
    fireEvent.focus(nameInput);
    fireEvent.change(nameInput, { target: { value: 'Анна' } });
    fireEvent.mouseDown(screen.getByText('Анна Смирнова'));

    // Role / company / tag / email / phone are prefilled from the picked person.
    expect((screen.getByPlaceholderText('Role / job title') as HTMLInputElement).value).toBe('Архитектор');
    expect((screen.getByPlaceholderText('Company') as HTMLInputElement).value).toBe('СтройГрупп');
    expect((screen.getByPlaceholderText('Tag') as HTMLInputElement).value).toBe('АР');
    expect((screen.getByPlaceholderText('Email') as HTMLInputElement).value).toBe('anna@stroy.example');
    expect((screen.getByPlaceholderText('Phone') as HTMLInputElement).value).toBe('+7900');

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      name: 'Анна Смирнова',
      company: 'СтройГрупп',
      role: 'Архитектор',
      email: 'anna@stroy.example',
      phone: '+7900',
      tag: 'АР',
    }));
  });

  it.each([
    ['Company', 'стр', 'company', 'СтройГрупп'],
    ['Role / job title', 'АРХ', 'role', 'Архитектор'],
    ['Tag', 'ар', 'tag', 'АР'],
    ['Email', 'an', 'email', 'anna@stroy.example'],
    ['Phone', '79', 'phone', '+7900'],
  ])('selecting a %s suggestion changes only that field', async (placeholder, query, field, value) => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(<AddContactForm onSave={onSave} onCancel={vi.fn()} people={people} />);
    const draft = { name: 'Вера', company: 'Север', role: 'Инженер', tag: 'КР', email: 'v@north.example', phone: '+7123' };
    const fill = (label: string, text: string) => {
      fireEvent.change(screen.getByPlaceholderText(label), { target: { value: text } });
    };
    fill('Full name', draft.name);
    fill('Company', draft.company);
    fill('Role / job title', draft.role);
    fill('Tag', draft.tag);
    fill('Email', draft.email);
    fill('Phone', draft.phone);

    fill(placeholder, query);
    const option = screen.getByRole('option');
    expect(option.textContent).toBe(value);
    fireEvent.mouseDown(option);

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...draft, [field]: value }));
  });

  it('navigates only matching values with the keyboard without submitting or cancelling', () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const source = [...people, { ...people[0], name: 'Вера', role: 'Главный архитектор' }];
    render(<AddContactForm onSave={onSave} onCancel={onCancel} people={source} />);
    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Борис' } });
    const role = screen.getByPlaceholderText('Role / job title');
    fireEvent.change(role, { target: { value: 'Анна' } });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.change(role, { target: { value: 'арх' } });
    fireEvent.keyDown(role, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.change(role, { target: { value: 'архи' } });
    fireEvent.keyDown(role, { key: 'ArrowDown' });
    fireEvent.keyDown(role, { key: 'Enter' });
    expect(role).toHaveValue('Главный архитектор');
    expect(screen.getByPlaceholderText('Full name')).toHaveValue('Борис');
    expect(screen.getByPlaceholderText('Company')).toHaveValue('');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('behaves like a plain form when no people are given', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(<AddContactForm onSave={onSave} onCancel={vi.fn()} />);

    const nameInput = screen.getByPlaceholderText('Full name');
    fireEvent.focus(nameInput);
    fireEvent.change(nameInput, { target: { value: 'Новый Контакт' } });
    // No suggestion list ever appears without known people.
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      name: 'Новый Контакт',
      company: '',
      role: '',
      email: '',
      phone: '',
      tag: '',
    }));
  });
});

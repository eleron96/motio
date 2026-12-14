import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CustomerBlock } from '@/features/projects/components/projectCard/CustomerBlock';
import { TeamBlock } from '@/features/projects/components/projectCard/TeamBlock';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));
vi.mock('@/shared/hooks/use-mobile', () => ({ useIsMobile: () => true }));

const anna = {
  name: 'Анна', company: 'Север', role: 'Архитектор', tag: 'Отдел',
  email: 'anna@north.example', phone: '+7 (900) 123',
};
const people = [
  anna,
  { name: 'Борис', company: 'СЕВЕР', role: 'Инженер', tag: 'отдел', email: null, phone: '+7900123' },
];

const openSheet = async (kind: 'customer' | 'external') => {
  const user = userEvent.setup();
  const save = vi.fn(async () => true);
  if (kind === 'customer') {
    render(
      <CustomerBlock
        customer={{ id: 'c1', name: 'Customer', industry: null }}
        contacts={[]}
        accentColor="#123456"
        canEdit
        people={people}
        onAddContact={save}
        onDeleteContact={vi.fn()}
        onUpdateContact={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Add customer contact' }));
  } else {
    render(
      <TeamBlock
        members={[]}
        taskFallbackMembers={[]}
        assigneesById={new Map()}
        workspaceAssignees={[]}
        canEdit
        people={people}
        onAddMember={save}
        onRemoveMember={vi.fn()}
        onUpdateAssigneeContact={vi.fn()}
        onUpdateExternalMember={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Add team member' }));
    await user.click(screen.getByRole('button', { name: 'External' }));
  }
  return { user, save, sheet: within(screen.getByRole('dialog')) };
};

describe.each(['customer', 'external'] as const)('Mobile %s contact suggestions', (kind) => {
  const scope = kind === 'customer' ? { customerId: 'c1' } : { kind: 'external' };
  const tagLabel = kind === 'customer' ? 'Tag' : 'Company / contractor';

  it('offers distinct values for each field and preserves the rest of the draft on tap', async () => {
    const { user, save, sheet } = await openSheet(kind);
    const name = sheet.getByRole('combobox', { name: 'Full name' });
    await user.type(name, 'Вера');
    for (const [label, query, value] of [
      ['Company', 'се', anna.company],
      ['Role / job title', 'АР', anna.role],
      [tagLabel, 'от', anna.tag],
      ['Email', 'an', anna.email],
      ['Phone', '90', anna.phone],
    ]) {
      const field = sheet.getByRole('combobox', { name: label });
      await user.type(field, query[0]);
      expect(sheet.queryByRole('listbox')).toBeNull();
      await user.type(field, query[1]);
      const option = within(sheet.getByRole('listbox', { name: label })).getByRole('option');
      expect(option.textContent).toBe(value);
      await user.pointer({ keys: '[TouchA]', target: option });
      expect(field).toHaveValue(value);
      expect(field).toHaveFocus();
      expect(name).toHaveValue('Вера');
      expect(sheet.queryByRole('listbox')).toBeNull();
    }
    expect(save).not.toHaveBeenCalled();
    await user.click(sheet.getByRole('button', { name: 'Add' }));
    expect(save).toHaveBeenCalledWith({ ...scope, ...anna, name: 'Вера' });
  });

  it('fills known details by name without erasing a missing email or submitting', async () => {
    const { user, save, sheet } = await openSheet(kind);
    await user.type(sheet.getByPlaceholderText('Email'), 'draft@example.com');
    await user.type(sheet.getByPlaceholderText('Full name'), 'Бо');
    await user.click(sheet.getByRole('option', { name: /Борис/ }));
    expect(save).not.toHaveBeenCalled();
    await user.click(sheet.getByRole('button', { name: 'Add' }));
    expect(save).toHaveBeenCalledWith({ ...scope, ...people[1], email: 'draft@example.com' });
  });

  it('dismisses suggestions before the sheet and accepts a keyboard selection', async () => {
    const { user, save, sheet } = await openSheet(kind);
    const name = sheet.getByPlaceholderText('Full name');
    await user.type(name, 'Ан');
    expect(sheet.getByRole('listbox')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(sheet.queryByRole('listbox')).toBeNull();
    expect(name).toHaveFocus();
    await user.keyboard('н{Enter}');
    expect(name).toHaveValue(anna.name);
    expect(sheet.getByPlaceholderText(tagLabel)).toHaveValue(anna.tag);
    expect(save).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it('fits suggestions above or below the input as a short sheet scrolls', async () => {
  const { user, sheet } = await openSheet('customer');
  const dialog = screen.getByRole('dialog');
  const company = sheet.getByPlaceholderText('Company');
  const bounds = (top: number, height: number): DOMRect => ({
    top, bottom: top + height, height, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}),
  });
  vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(bounds(100, 240));
  const getBounds = vi.spyOn(company.parentElement!, 'getBoundingClientRect');
  getBounds.mockReturnValue(bounds(280, 40));
  await user.type(company, 'се');
  const list = sheet.getByRole('listbox');
  expect(list).toHaveClass('bottom-full');
  expect(parseFloat(list.style.maxHeight)).toBeLessThan(180);
  getBounds.mockReturnValue(bounds(130, 40));
  fireEvent.scroll(dialog);
  expect(list).toHaveClass('top-full');
  expect(parseFloat(list.style.maxHeight)).toBeLessThan(170);
  expect(company).toHaveValue('се');
});

it('does not suggest external data when adding a workspace member', async () => {
  const { user, sheet } = await openSheet('external');
  await user.click(sheet.getByRole('button', { name: 'Motio' }));
  await user.type(sheet.getByPlaceholderText('Role / job title'), 'Ар');
  expect(sheet.queryByRole('listbox')).toBeNull();
});

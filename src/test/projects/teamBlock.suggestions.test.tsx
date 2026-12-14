import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TeamBlock } from '@/features/projects/components/projectCard/TeamBlock';
import type { KnownPerson } from '@/features/projects/lib/knownPeople';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));

const person: KnownPerson = {
  name: 'Анна', company: 'Север', role: 'Архитектор', tag: 'АР',
  email: 'anna@north.example', phone: '+7900', usageCount: 2,
};

const openExternalForm = async () => {
  const user = userEvent.setup();
  const onAddMember = vi.fn(async () => true);
  render(
    <TeamBlock
      members={[]}
      taskFallbackMembers={[]}
      assigneesById={new Map()}
      workspaceAssignees={[]}
      canEdit
      people={[person, { ...person, name: 'Борис', email: 'boris@north.example' }]}
      onAddMember={onAddMember}
      onRemoveMember={vi.fn()}
      onUpdateAssigneeContact={vi.fn()}
      onUpdateExternalMember={vi.fn()}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Add team member' }));
  await user.click(screen.getByRole('button', { name: 'External' }));
  return { user, onAddMember };
};

describe('TeamBlock — external member suggestions', () => {
  it('offers a shared company once and keeps the rest of the draft intact', async () => {
    const { user, onAddMember } = await openExternalForm();
    await user.type(screen.getByPlaceholderText('Full name'), 'Вера');
    await user.type(screen.getByPlaceholderText('Role / job title'), 'Инженер');
    await user.type(screen.getByPlaceholderText('Company'), 'сев');

    const list = screen.getByRole('listbox');
    expect(list).not.toHaveTextContent(/Анна|Борис|Архитектор|@/);
    await user.click(within(list).getByText('Север'));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAddMember).toHaveBeenCalledWith({
      kind: 'external', name: 'Вера', company: 'Север', role: 'Инженер',
      tag: null, email: null, phone: null,
    });
  });

  it('still fills the whole contact when a name is selected with Enter', async () => {
    const { user, onAddMember } = await openExternalForm();
    await user.type(screen.getByPlaceholderText('Full name'), 'Ан{Enter}');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAddMember).toHaveBeenCalledWith({
      kind: 'external', name: 'Анна', company: 'Север', role: 'Архитектор',
      tag: 'АР', email: 'anna@north.example', phone: '+7900',
    });
  });
});

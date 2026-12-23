import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectTaskDetailsDialog } from '@/features/projects/components/ProjectTaskDetailsDialog';
import { useLocaleStore } from '@/shared/store/localeStore';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
}));

const renderDialog = ({
  description = '',
  shownDescription = description,
  priority = null,
}: { description?: string; shownDescription?: string; priority?: string | null } = {}) => render(
  <ProjectTaskDetailsDialog
    open
    onOpenChange={vi.fn()}
    selectedTask={{
      id: 'task-1',
      title: 'Facade pylon',
      statusId: 'status-1',
      assigneeIds: [],
      startDate: '2026-08-14',
      endDate: '2026-08-14',
      typeId: 'type-1',
      priority,
      tagIds: [],
      description,
    } as never}
    selectedTaskProject={null}
    selectedTaskCustomer={null}
    selectedTaskRepeatMeta={null}
    statusById={new Map([['status-1', { id: 'status-1', name: 'To Do', emoji: null } as never]])}
    assigneeById={new Map()}
    taskTypeById={new Map([['type-1', { id: 'type-1', name: 'BIM support' } as never]])}
    selectedTaskTags={[]}
    selectedTaskDescription={shownDescription}
    onGoToTask={vi.fn()}
    onClose={vi.fn()}
  />,
);

describe('ProjectTaskDetailsDialog', () => {
  afterEach(() => {
    useLocaleStore.setState({ locale: 'en' });
  });

  it('writes the dates in the interface language', () => {
    useLocaleStore.setState({ locale: 'ru' });
    renderDialog();

    expect(screen.getByText('14 авг. 2026')).toBeInTheDocument();
  });

  it.each([
    ['low', 'Low'],
    ['medium', 'Medium'],
    ['high', 'High'],
    [null, 'None'],
  ])('shows priority %s as "%s"', (priority, label) => {
    renderDialog({ priority });

    expect(screen.getByText('Priority').nextElementSibling).toHaveTextContent(new RegExp(`^${label}$`));
  });

  it('shows a description stored without formatting as text, line breaks included', () => {
    renderDialog({
      description: '<span>x &lt; 5<br>  &lt;i.ivanov@firma.example&gt;</span>',
      shownDescription: 'x < 5\n  <i.ivanov@firma.example>',
    });

    const text = document.querySelector('.task-description');
    expect(text?.textContent).toBe('x < 5\n  <i.ivanov@firma.example>');
    expect(text?.className).toContain('whitespace-pre-wrap');
  });

  it('shows a formatted description as HTML', () => {
    renderDialog({ description: '<span>x</span> <b>жирно</b>' });

    expect(document.querySelector('.task-description b')?.textContent).toBe('жирно');
  });

  it('scrolls a long description inside a capped card, buttons outside it', () => {
    renderDialog({ description: 'A radius pylon family. '.repeat(200) });

    // The card takes a height ceiling instead of growing past the viewport.
    expect(screen.getByRole('dialog').className).toContain('max-h-[85svh]');

    // The description lives in the scrollport; the actions sit below it, so they
    // stay reachable however long the text runs.
    const scrollport = screen.getByTestId('project-task-details-scroll');
    expect(scrollport.className).toContain('overflow-y-auto');
    expect(scrollport).toHaveTextContent('A radius pylon family.');
    expect(scrollport).not.toContainElement(screen.getByRole('button', { name: 'Go to task' }));
    screen.getAllByRole('button', { name: 'Close' }).forEach((button) => {
      expect(scrollport).not.toContainElement(button);
    });
  });
});

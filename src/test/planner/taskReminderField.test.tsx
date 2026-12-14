import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
  plural: (value: number, forms: { one: string; other: string }) => (
    (value === 1 ? forms.one : forms.other).replace('#', String(value))
  ),
}));

// The phone variant lists the options as plain buttons, which jsdom can click.
vi.mock('@/shared/hooks/use-mobile', () => ({
  useIsMobile: () => true,
}));

import { TaskReminderField } from '@/features/planner/components/TaskReminderField';

const renderField = (props: Partial<React.ComponentProps<typeof TaskReminderField>> = {}) => {
  const onChange = vi.fn();
  render(
    <TaskReminderField
      value={null}
      onChange={onChange}
      startDate="2026-11-25"
      assigneeCount={1}
      idPrefix="test"
      {...props}
    />,
  );
  return { onChange };
};

// The field's button is named by its label; its text is the current choice.
const openPicker = () => fireEvent.click(screen.getByRole('button', { name: 'Reminder' }));

describe('TaskReminderField', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    // Monday 23 November 2026, 12:00 — two days before the task starts.
    vi.setSystemTime(new Date(2026, 10, 23, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('offers the start day, one and two days before and a week before', () => {
    renderField();
    openPicker();

    const dialog = screen.getByRole('dialog', { name: 'Reminder' });
    const labels = Array.from(dialog.querySelectorAll('[role="option"], [role="radio"], button'))
      .map((node) => node.textContent?.trim())
      .filter(Boolean);
    for (const label of ['No reminder', 'On the start day', '1 day before', '2 days before', '1 week before']) {
      expect(labels.some((text) => text?.includes(label)), label).toBe(true);
    }
  });

  it('preserves the chosen time when changing days, and reports null for no reminder', () => {
    const { onChange } = renderField({ value: { daysBefore: 0, timeMinutes: 875 } });
    openPicker();
    fireEvent.click(screen.getByText('1 day before'));
    expect(onChange).toHaveBeenLastCalledWith({ daysBefore: 1, timeMinutes: 875 });

    openPicker();
    fireEvent.click(screen.getAllByText('No reminder').at(-1)!);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('says when the assignees will be notified', () => {
    renderField({ value: { daysBefore: 1, timeMinutes: 540 } });
    expect(screen.getByText('Assignees get a notification on November 24 at 9:00 AM in their time zone.')).toBeInTheDocument();
  });

  it('says nothing under the field while no reminder is set', () => {
    renderField({ value: null });
    expect(screen.queryByLabelText('Reminder time')).not.toBeInTheDocument();
    expect(screen.queryByText(/notification on/)).not.toBeInTheDocument();
    expect(screen.queryByText(/already passed/)).not.toBeInTheDocument();
  });

  it('keeps today available after 09:00', () => {
    const { onChange } = renderField();
    openPicker();
    fireEvent.click(screen.getByText('2 days before'));
    expect(onChange).toHaveBeenCalledWith({ daysBefore: 2, timeMinutes: 540 });
  });

  it('refreshes the hint on the selected minute while the card stays open', () => {
    vi.setSystemTime(new Date(2026, 10, 23, 14, 29, 59));
    renderField({ value: { daysBefore: 2, timeMinutes: 870 } });
    expect(screen.getByText(/November 23 at 2:30 PM/)).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText(/already passed/)).toBeInTheDocument();
  });

  it('previews the new minute and commits the complete time once on blur', () => {
    const { onChange } = renderField({ value: { daysBefore: 2, timeMinutes: 540 } });
    expect(screen.getByText(/already passed/)).toBeInTheDocument();
    const time = screen.getByLabelText('Reminder time');
    expect(time).toHaveValue('09:00');
    fireEvent.change(time, { target: { value: '14:00' } });
    fireEvent.change(time, { target: { value: '14:35' } });
    expect(screen.queryByText(/already passed/)).not.toBeInTheDocument();
    expect(screen.getByText(/November 23 at 2:35 PM/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(time);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ daysBefore: 2, timeMinutes: 875 });
  });

  it('shows midnight and disables both controls for viewers', () => {
    renderField({ value: { daysBefore: 1, timeMinutes: 0 }, disabled: true });
    expect(screen.getByRole('button', { name: 'Reminder' })).toBeDisabled();
    expect(screen.getByLabelText('Reminder time')).toHaveValue('00:00');
    expect(screen.getByLabelText('Reminder time')).toBeDisabled();
  });

  it('asks for an assignee when the task has none', () => {
    renderField({ value: { daysBefore: 1, timeMinutes: 540 }, assigneeCount: 0 });
    expect(screen.getByText('Add an assignee: the reminder goes to the people on the task.')).toBeInTheDocument();
  });

  it('does not let a past moment be picked', () => {
    const { onChange } = renderField({ value: null });
    openPicker();
    // A week before 25 November was 18 November.
    fireEvent.click(screen.getByText('1 week before'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProjectsDialogs } from '@/features/projects/components/ProjectsDialogs';

/**
 * Deleting a project or a customer takes other people's work with it (0003,
 * 0082, 0084 for a project, 0081 for a customer) and has no undo, so the
 * question must name what goes and what stays before anyone presses "Delete".
 */

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));

// Only the two questions matter here; the neighbouring dialog trees are stubbed.
vi.mock('@/features/workspace/components/WorkspaceCommonDialogs', () => ({
  WorkspaceCommonDialogs: () => null,
}));
vi.mock('@/features/planner/components/timeline/MilestoneDialog', () => ({ MilestoneDialog: () => null }));
vi.mock('@/features/projects/components/ProjectTaskDetailsDialog', () => ({ ProjectTaskDetailsDialog: () => null }));
vi.mock('@/features/projects/components/CustomerFormDialogs', () => ({ CustomerFormDialogs: () => null }));
vi.mock('@/features/projects/components/ProjectFormDialogs', () => ({ ProjectFormDialogs: () => null }));

type DialogsProps = React.ComponentProps<typeof ProjectsDialogs>;

const renderDialogs = (props: Partial<DialogsProps>) => {
  render(
    <ProjectsDialogs
      {...({
        canEdit: true,
        setDeleteProjectOpen: vi.fn(),
        setDeleteProjectTarget: vi.fn(),
        setDeleteCustomerOpen: vi.fn(),
        setDeleteCustomerTarget: vi.fn(),
        ...props,
      } as unknown as DialogsProps)}
    />,
  );
};

describe('delete questions', () => {
  it('says what a project takes with it, what stays, and that there is no way back', () => {
    const handleConfirmDeleteProject = vi.fn(async () => {});
    renderDialogs({ deleteProjectOpen: true, deleteProjectLabel: 'Harbour Bridge (HB-1)', handleConfirmDeleteProject });

    expect(screen.getByRole('alertdialog', { name: 'Delete project?' })).toHaveAccessibleDescription(
      '"Harbour Bridge (HB-1)" will be deleted with its milestones, notes and team list. '
      + 'Its tasks will stay without a project. This cannot be undone.',
    );
    expect(handleConfirmDeleteProject).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(handleConfirmDeleteProject).toHaveBeenCalledTimes(1);
  });

  it('says that a customer takes its contacts with it, while its projects stay', () => {
    const handleConfirmDeleteCustomer = vi.fn(async () => {});
    renderDialogs({ deleteCustomerOpen: true, deleteCustomerLabel: 'North Studio', handleConfirmDeleteCustomer });

    expect(screen.getByRole('alertdialog', { name: 'Delete customer?' })).toHaveAccessibleDescription(
      '"North Studio" will be deleted with its contacts. '
      + 'Its projects will stay without a customer. This cannot be undone.',
    );
    expect(handleConfirmDeleteCustomer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(handleConfirmDeleteCustomer).toHaveBeenCalledTimes(1);
  });
});

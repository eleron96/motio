import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { TaskComment } from '@/features/planner/types/planner';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
}));

const mocks = vi.hoisted(() => ({ update: vi.fn(), toast: vi.fn() }));
vi.mock('@/infrastructure/tasks/taskCommentsRepository', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/infrastructure/tasks/taskCommentsRepository')>()),
  updateTaskComment: mocks.update,
}));
vi.mock('@/shared/ui/sonner', () => ({ toast: Object.assign(mocks.toast, { error: vi.fn() }) }));
// The menu opens on a pointer event jsdom does not have.
vi.mock('@/shared/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuItem: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
}));

import { TaskCommentItem } from '@/features/planner/components/TaskCommentItem';

const comment: TaskComment = {
  id: 'comment-1',
  taskId: 'task-1',
  authorId: 'user-1',
  authorDisplayName: 'Anna',
  authorAvatarUrl: null,
  authorStatus: 'ACTIVE',
  content: '<p>Drawings are in the shared folder.</p>',
  mentionedUserIds: [],
  createdAt: '2026-11-09T11:57:00Z',
  updatedAt: '2026-11-09T11:57:00Z',
  isEdited: false,
};

const editedHtml = '<p>Drawings are in the archive.</p>';

const openEditor = async (onUpdated = vi.fn()) => {
  const { container } = render(
    <TaskCommentItem
      comment={comment}
      currentUserId="user-1"
      isAdmin={false}
      workspaceId="workspace-1"
      mentionCandidates={[]}
      mentionsLoading={false}
      onUpdated={onUpdated}
      onDeleted={vi.fn()}
    />,
  );
  fireEvent.click(await screen.findByText('Edit'));
  const editor = container.querySelector('[contenteditable]') as HTMLElement;
  await act(async () => {
    editor.innerHTML = editedHtml;
    fireEvent.input(editor);
  });
  return { container, onUpdated };
};

// jsdom has no innerText; the editor reads the typed text through it.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get(this: HTMLElement) { return this.textContent ?? ''; },
  });
});
afterAll(() => {
  delete (HTMLElement.prototype as { innerText?: string }).innerText;
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TaskCommentItem — saving an edit', () => {
  it('keeps the edited text on the screen when the save fails', async () => {
    mocks.update.mockResolvedValue({ error: 'offline' });
    const { container, onUpdated } = await openEditor();
    fireEvent.click(screen.getByText('Update'));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(
      'Failed to update comment',
      { description: 'offline' },
    ));
    expect(container.querySelector('[contenteditable]')?.innerHTML).toBe(editedHtml);
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it('closes the editor when the save succeeds', async () => {
    const saved = { ...comment, content: editedHtml, isEdited: true };
    mocks.update.mockResolvedValue({ data: saved });
    const { container, onUpdated } = await openEditor();
    fireEvent.click(screen.getByText('Update'));

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(saved));
    expect(container.querySelector('[contenteditable]')).toBeNull();
  });
});

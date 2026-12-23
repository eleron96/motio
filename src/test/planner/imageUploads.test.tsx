import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react';

/**
 * A picture can be added in three places: a description, a comment and a
 * subtask. All of them hand the file over as it is (the repository prepares it
 * and checks the size after that) and explain a refusal in the same words.
 */

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
}));

const mocks = vi.hoisted(() => ({ uploadUrl: vi.fn(), uploadFile: vi.fn(), toast: vi.fn() }));
vi.mock('@/infrastructure/tasks/taskMediaRepository', () => ({
  isTaskMediaStorageAvailable: () => true,
  uploadTaskMedia: mocks.uploadUrl,
  uploadTaskMediaFile: mocks.uploadFile,
  buildTaskMediaUrl: (image: { id: string }) => `https://app.example/functions/v1/task-media/${image.id}`,
}));
vi.mock('@/shared/ui/sonner', () => ({ toast: Object.assign(mocks.toast, { error: vi.fn() }) }));

import { CommentEditor } from '@/features/planner/components/CommentEditor';
import { RichTextEditor } from '@/features/planner/components/RichTextEditor';
import { useDraftSubtaskImages } from '@/features/planner/hooks/useDraftSubtaskImages';
import { useSubtaskImages } from '@/features/planner/hooks/useSubtaskImages';
import { MAX_TASK_IMAGE_BYTES, TaskImageError } from '@/shared/domain/taskImagePreparation';

const photo = (name = 'IMG_0001.jpg', type = 'image/jpeg', size = 1000) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

const pickIn = (container: HTMLElement, file: File) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
};

const places: Array<[string, ReturnType<typeof vi.fn>, (file: File) => void]> = [
  ['a description', mocks.uploadUrl, (file) => {
    const { container } = render(<RichTextEditor value="" onChange={vi.fn()} workspaceId="ws-1" />);
    pickIn(container, file);
  }],
  ['a comment', mocks.uploadUrl, (file) => {
    const { container } = render(<CommentEditor workspaceId="ws-1" mentionCandidates={[]} onSave={vi.fn()} />);
    pickIn(container, file);
  }],
  ['a subtask of an open task', mocks.uploadFile, (file) => {
    const { result } = renderHook(() => useSubtaskImages({
      taskId: 'task-1',
      currentWorkspaceId: 'ws-1',
      canEdit: true,
      subtasksRef: { current: [] },
      setSubtasks: vi.fn(),
      updateTaskSubtaskImages: vi.fn(async () => ({})),
      releaseTaskMedia: vi.fn(),
    }));
    act(() => { result.current.controller.attach(null, [file]); });
  }],
  ['a subtask of a new task', mocks.uploadFile, (file) => {
    const { result } = renderHook(() => useDraftSubtaskImages({
      workspaceId: 'ws-1', enabled: true, releaseTaskMedia: vi.fn(),
    }));
    act(() => { result.current.attach('draft-1', [file]); });
  }],
];

beforeEach(() => {
  vi.clearAllMocks();
  document.execCommand = vi.fn(() => true);
  mocks.uploadUrl.mockResolvedValue('https://app.example/functions/v1/task-media/m1?token=t1');
  mocks.uploadFile.mockResolvedValue({ id: 'm1', token: 't1' });
});

describe.each(places)('a picture for %s', (_place, upload, add) => {
  it('is not turned away for its size before it is prepared', async () => {
    const heavy = photo('IMG_0001.jpg', 'image/jpeg', MAX_TASK_IMAGE_BYTES * 3);
    add(heavy);

    await waitFor(() => expect(upload).toHaveBeenCalledWith('ws-1', heavy));
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it('is taken as HEIC by its name when the system gives no type', async () => {
    const heic = photo('IMG_0002.HEIC', '');
    add(heic);

    await waitFor(() => expect(upload).toHaveBeenCalledWith('ws-1', heic));
  });

  it.each([
    ['too-large', 'Maximum image size is 5 MB.'],
    ['heic', "This browser can't open HEIC photos. Save the photo as JPEG and add it again."],
    ['unreadable', "Couldn't open this image. The file may be damaged."],
  ] as const)('says why it was refused: %s', async (reason, description) => {
    upload.mockRejectedValueOnce(new TaskImageError(reason));
    add(photo());

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('Failed to upload image', { description }));
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });

  it("passes on the server's own words", async () => {
    upload.mockRejectedValueOnce(new Error('Workspace storage quota exceeded.'));
    add(photo());

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(
      'Failed to upload image',
      { description: 'Workspace storage quota exceeded.' },
    ));
  });
});

describe.each([
  ['a description', () => render(<RichTextEditor value="" onChange={vi.fn()} workspaceId="ws-1" />)],
  ['a comment', () => render(<CommentEditor workspaceId="ws-1" mentionCandidates={[]} onSave={vi.fn()} />)],
] as const)('a HEIC without a type brought into %s', (_place, renderEditor) => {
  const editorOf = (container: HTMLElement) => container.querySelector('[contenteditable]') as HTMLElement;
  const carry = (file: File) => ({
    types: ['Files'],
    files: [file],
    items: [{ kind: 'file', type: file.type, getAsFile: () => file }],
    getData: () => '',
  });

  it.each(['drop', 'paste'] as const)('goes up on %s', async (gesture) => {
    const heic = photo('IMG_0003.heic', '');
    const editor = editorOf(renderEditor().container);
    const wentToBrowser = gesture === 'drop'
      ? fireEvent.drop(editor, { dataTransfer: carry(heic) })
      : fireEvent.paste(editor, { clipboardData: carry(heic) });

    expect(wentToBrowser).toBe(false);
    await waitFor(() => expect(mocks.uploadUrl).toHaveBeenCalledWith('ws-1', heic));
  });
});

describe('a file without a type over a description', () => {
  it('is accepted while dragged, and not opened by the browser when it is no picture', () => {
    const { container } = render(<RichTextEditor value="" onChange={vi.fn()} workspaceId="ws-1" />);
    const editor = container.querySelector('[contenteditable]') as HTMLElement;
    const unknown = photo('notes', '');
    const dataTransfer = { types: ['Files'], files: [unknown], items: [{ kind: 'file', type: '' }] };

    expect(fireEvent.dragOver(editor, { dataTransfer })).toBe(false);
    expect(fireEvent.drop(editor, { dataTransfer })).toBe(false);
    expect(mocks.uploadUrl).not.toHaveBeenCalled();
  });
});

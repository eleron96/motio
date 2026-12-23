import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * A mention and a picture go exactly where the person is writing. jsdom has no
 * execCommand, so this one does what Chrome does, down to its habit of taking
 * the caret off a line that has become empty.
 */

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
}));
const upload = vi.hoisted(() => vi.fn());
vi.mock('@/infrastructure/tasks/taskMediaRepository', () => ({ uploadTaskMedia: upload }));

import { CommentEditor } from '@/features/planner/components/CommentEditor';
import { selectRange } from '@/features/planner/lib/richTextEditorDom';

const caretAt = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  selectRange(range);
};

const execCommand = (command: string, _ui?: boolean, html = '') => {
  const range = window.getSelection()!.getRangeAt(0);
  const line = range.startContainer.parentElement;
  range.deleteContents();
  if (command === 'delete') return true;
  const previous = line?.previousSibling;
  if (line?.tagName === 'DIV' && line.textContent === '' && previous) range.setStartAfter(previous);
  range.collapse(true);
  const { content } = Object.assign(document.createElement('template'), { innerHTML: html });
  const last = content.lastChild!;
  range.insertNode(content);
  caretAt(last.parentNode!, Array.from(last.parentNode!.childNodes).indexOf(last as ChildNode) + 1);
  return true;
};

const renderEditor = () => {
  const { container } = render(
    <CommentEditor
      workspaceId="ws-1"
      mentionCandidates={[{ userId: 'user-2', name: 'Борис' }] as never}
      onSave={vi.fn()}
    />,
  );
  return container.querySelector('[contenteditable]') as HTMLDivElement;
};

describe('what is inserted into a comment', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(execCommand) });
    upload.mockResolvedValue('https://site.example/1.png');
  });
  afterEach(() => {
    Reflect.deleteProperty(document, 'execCommand');
  });

  it('a mention typed on a line of its own stays on that line', async () => {
    const editor = renderEditor();
    editor.focus();
    editor.innerHTML = 'раз<div>@Бо</div>';
    caretAt(editor.querySelector('div')!.firstChild!, 3);
    fireEvent.input(editor);

    fireEvent.mouseDown(await screen.findByText('Борис'));
    const lines = Array.from(editor.childNodes).map((line) => line.textContent?.replace(/\u00a0/g, ' '));
    expect(lines).toEqual(['раз', '@Борис ']);
    expect(editor.lastElementChild?.querySelector('.comment-mention')?.textContent).toBe('@Борис');
  });

  it('a pasted picture goes to the caret, not to the place clicked last', async () => {
    const editor = renderEditor();
    editor.focus();
    caretAt(editor, 0);
    fireEvent.mouseUp(editor);
    editor.append('раздва');
    caretAt(editor.firstChild!, 3);

    const file = new File(['x'], 's.png', { type: 'image/png' });
    await act(async () => { fireEvent.paste(editor, { clipboardData: { files: [file], getData: () => '' } }); });
    await waitFor(() => expect(editor.querySelector('img')).not.toBeNull());
    const picture = editor.querySelector('.rte-image')!;
    expect([picture.previousSibling?.textContent, picture.nextSibling?.textContent]).toEqual(['раз', 'два']);
  });
});

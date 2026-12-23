import React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
}));
vi.mock('@/shared/lib/supabaseClient', () => ({
  supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: null } })) } },
}));
vi.mock('@/infrastructure/tasks/taskMediaRepository', () => ({
  uploadTaskMedia: vi.fn(),
}));

import { CommentEditor } from '@/features/planner/components/CommentEditor';

/** Text in angle brackets survives sending, a failed save and editing. */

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

const TYPED = 'Иван <ivan@firma.example>';
const STORED = '<span>Иван &lt;ivan@firma.example&gt;</span>';

const renderEditor = (props: Partial<React.ComponentProps<typeof CommentEditor>> = {}) => {
  const onSave = vi.fn(props.onSave ?? (async () => undefined));
  const utils = render(
    <CommentEditor workspaceId="ws-1" mentionCandidates={[]} saveLabel="Send" {...props} onSave={onSave} />,
  );
  const editor = utils.container.querySelector('[contenteditable]') as HTMLElement;
  const type = (text: string) => {
    editor.textContent = text;
    fireEvent.input(editor);
  };
  const send = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send' })); });
  return { ...utils, editor, onSave, type, send };
};

describe('CommentEditor and text in angle brackets', () => {
  it('sends the escaped text, counts and shares what was typed', async () => {
    const onDraftTextChange = vi.fn();
    const { onSave, type, send } = renderEditor({ onDraftTextChange });
    type(TYPED);

    expect(screen.getByText(`${TYPED.length}/1000`)).toBeInTheDocument();
    expect(onDraftTextChange).toHaveBeenLastCalledWith(TYPED);

    await send();
    expect(onSave).toHaveBeenCalledWith(STORED);
  });

  it('puts the typed text back after a failed save and sends it again unchanged', async () => {
    const onDraftTextChange = vi.fn();
    const { editor, onSave, type, send } = renderEditor({
      emptyWhileSaving: true,
      onDraftTextChange,
      onSave: async () => { throw new Error('offline'); },
    });
    type(TYPED);

    await send();
    expect(editor.textContent).toBe(TYPED);
    expect(onDraftTextChange).toHaveBeenLastCalledWith(TYPED);

    await send();
    expect(onSave.mock.calls).toEqual([[STORED], [STORED]]);
  });

  it('opens an old escaped comment as the text it shows and stores an edit by the rule', async () => {
    const { editor, onSave, type, send } = renderEditor({ initialValue: 'x &lt; 5 &amp; y' });
    expect(editor.textContent).toBe('x < 5 & y');

    type('x < 6 & y');
    await send();
    expect(onSave).toHaveBeenCalledWith('<span>x &lt; 6 &amp; y</span>');
  });
});

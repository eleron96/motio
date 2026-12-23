import React, { useState } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => (
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), '')
  ),
}));
vi.mock('@/infrastructure/tasks/taskMediaRepository', () => ({
  uploadTaskMedia: vi.fn(),
}));

import { RichTextEditor } from '@/features/planner/components/RichTextEditor';

/**
 * Opening a stored text and leaving it untouched must not rewrite it, even when
 * the editor would store the same text differently today.
 */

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

const renderEditor = (stored: string) => {
  const onChange = vi.fn();
  let replaceValue: (value: string) => void = () => undefined;
  const Parent = () => {
    const [value, setValue] = useState(stored);
    replaceValue = setValue;
    return (
      <RichTextEditor
        id="description"
        value={value}
        onChange={(next) => { onChange(next); setValue(next); }}
        workspaceId="w1"
      />
    );
  };
  render(<Parent />);
  const editor = document.getElementById('description') as HTMLDivElement;
  const type = (text: string) => {
    editor.textContent = text;
    fireEvent.input(editor);
  };
  return { editor, onChange, type, replaceValue: (value: string) => act(() => replaceValue(value)) };
};

describe('RichTextEditor and an untouched value', () => {
  it.each([
    ['plain text with a bracket', 'x < 5'],
    ['an address that starts like a tag', 'Иван <i.ivanov@firma.example>'],
    ['plain text with an entity', 'AT&T и &amp;'],
    ['plain lines', 'раз\nдва'],
    ['the stored form of the rule', '<span>x &lt; 5<br>y</span>'],
    ['formatting', '<p>раз</p><p><b>два</b></p>'],
    ['a picture without a width', 'смотри <img src="https://site.example/a.png" alt="a">'],
    ['markup the editor writes differently', '<P>раз<br/>два</P>'],
    ['nothing but spaces', '  '],
  ])('saves nothing for %s', (_case, stored) => {
    const { editor, onChange } = renderEditor(stored);
    fireEvent.focus(editor);
    fireEvent.blur(editor);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('returns to the stored string when an edit is undone', () => {
    const { onChange, type } = renderEditor('x < 5');
    type('x < 56');
    expect(onChange).toHaveBeenLastCalledWith('<span>x &lt; 56</span>');
    type('x < 5');
    expect(onChange).toHaveBeenLastCalledWith('x < 5');
  });

  it('follows a value replaced from outside', () => {
    const { editor, onChange, type, replaceValue } = renderEditor('x < 5');
    replaceValue('y < 7');
    expect(editor.textContent).toBe('y < 7');
    fireEvent.blur(editor);
    expect(onChange).not.toHaveBeenCalled();
    type('x < 5');
    expect(onChange).toHaveBeenLastCalledWith('<span>x &lt; 5</span>');
  });

  it('empties the box when everything is deleted', () => {
    const { editor, onChange } = renderEditor('x < 5');
    editor.innerHTML = '<br>';
    fireEvent.input(editor);
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(editor.innerHTML).toBe('');
  });
});

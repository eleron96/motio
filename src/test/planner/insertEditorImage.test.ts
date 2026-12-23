import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractEditorValue, insertEditorImage, selectionInside, selectRange } from '@/features/planner/lib/richTextEditorDom';

/**
 * Several pictures pasted, chosen or dropped at once are inserted one after
 * another at the caret. They must stand in their order and in one place, and
 * whatever is typed next must follow them.
 */

/** jsdom has no execCommand; like Chrome, this one leaves the caret before the picture. */
const insertHtmlAtCaret = (_command: string, _ui?: boolean, html = '') => {
  const range = window.getSelection()!.getRangeAt(0);
  const { content } = Object.assign(document.createElement('template'), { innerHTML: html });
  range.insertNode(content);
  range.collapse(true);
  selectRange(range);
  return true;
};

const caretAt = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  selectRange(range);
};

const contentOf = (editor: HTMLElement) => Array.from(editor.childNodes)
  .map((node) => (node instanceof HTMLElement ? `[${node.querySelector('img')?.alt}]` : node.textContent))
  .join('');

describe('insertEditorImage', () => {
  let editor: HTMLDivElement;

  beforeEach(() => {
    editor = document.createElement('div');
    document.body.append(editor);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(insertHtmlAtCaret) });
  });
  afterEach(() => {
    editor.remove();
    Reflect.deleteProperty(document, 'execCommand');
  });

  const insert = (place: Range | null, name: string) => (
    insertEditorImage(editor, place, `https://site.example/${name}.png`, name)
  );
  const insertThree = () => ['1', '2', '3'].reduce(insert, selectionInside(editor));
  const type = (text: string) => window.getSelection()!.getRangeAt(0).insertNode(document.createTextNode(text));

  it.each([
    ['at the end of the text', 'фото:', 5, 'фото:[1][2][3]'],
    ['in the middle of a word', 'лестница', 3, 'лес[1][2][3]тница'],
  ])('keeps the order of several pictures %s', (_case, text, offset, expected) => {
    editor.textContent = text;
    caretAt(editor.firstChild!, offset);
    insertThree();
    expect(contentOf(editor)).toBe(expected);
  });

  it('keeps the order in an empty editor and puts the next letter behind them', () => {
    caretAt(editor, 0);
    insertThree();
    type('!');
    expect(contentOf(editor)).toBe('[1][2][3]!');
  });

  it('leaves the caret alone when the person typed on while the picture was uploading', () => {
    editor.contentEditable = 'true';
    editor.tabIndex = 0;
    editor.focus();
    editor.textContent = 'см. ';
    caretAt(editor.firstChild!, 4);
    const place = selectionInside(editor);
    editor.append('здесь');
    caretAt(editor.lastChild!, 5);

    insert(place, '1');
    type(' ошибка');
    expect(contentOf(editor)).toBe('см. [1]здесь ошибка');
  });

  it('puts the wrapper back when the browser drops it in a list, and keeps the text typed next', () => {
    vi.mocked(document.execCommand).mockImplementation((command, ui, html = '') => {
      const { content } = Object.assign(document.createElement('template'), { innerHTML: html });
      return insertHtmlAtCaret(command, ui, content.firstElementChild!.innerHTML);
    });
    editor.innerHTML = '<ul><li>раз</li></ul>';
    caretAt(editor.querySelector('li')!.firstChild!, 3);

    insert(selectionInside(editor), '1');
    type('три');
    expect(contentOf(editor.querySelector('li')!)).toBe('раз[1]три');
    expect(editor.querySelectorAll('.rte-image-handle')).toHaveLength(1);
  });
});

it('text the browser let somebody type into a resize handle is stored', () => {
  const editor = document.createElement('div');
  editor.innerHTML = '<span class="rte-image"><img src="https://site.example/1.png">'
    + '<span class="rte-image-handle">три</span></span>';
  expect(extractEditorValue(editor)).toMatch(/^<img [^>]*>три$/);
});

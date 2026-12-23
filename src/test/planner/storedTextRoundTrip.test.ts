import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/lib/supabaseClient', () => ({ supabase: {} }));

import * as commentDom from '@/features/planner/lib/commentEditorDom';
import * as descriptionDom from '@/features/planner/lib/richTextEditorDom';
import { sanitizeProjectActivityContent } from '@/features/projects/lib/projectActivityContent';
import { buildFeedSnippetHtml, renderRichTextHtml } from '@/features/projects/lib/projectActivityHtml';
import { readPlainText } from '@/shared/domain/storedText';
import { getCommentPlainLength, sanitizeCommentHtml } from '@/infrastructure/tasks/taskCommentsRepository';

/**
 * Text typed in a description, a comment or a project note comes back exactly
 * as it was typed: typed → stored → shown → opened for editing → stored again.
 */

/** [what it is, typed text, stored value] */
const TYPED_TEXT: Array<[string, string, string]> = [
  ['plain words', 'Купить краску', 'Купить краску'],
  ['an ampersand on its own', 'A & B', 'A & B'],
  ['a closing bracket on its own', 'ширина > 5', 'ширина > 5'],
  ['an ampersand before a letter', 'AT&T', '<span>AT&amp;T</span>'],
  [
    'a link whose parameter reads as an entity',
    'https://site.example/?id=1&region=2&copy=3',
    '<span>https://site.example/?id=1&amp;region=2&amp;copy=3</span>',
  ],
  ['a comparison', 'x < 5', '<span>x &lt; 5</span>'],
  ['an address in brackets', 'Иван <ivan@firma.example>', '<span>Иван &lt;ivan@firma.example&gt;</span>'],
  [
    'an address that starts like a tag',
    'Иван <i.ivanov@firma.example>',
    '<span>Иван &lt;i.ivanov@firma.example&gt;</span>',
  ],
  ['a placeholder in brackets', 'порт <TOKEN> в конфиге', '<span>порт &lt;TOKEN&gt; в конфиге</span>'],
  ['tags typed as text', 'набрано <b>жирно</b>', '<span>набрано &lt;b&gt;жирно&lt;/b&gt;</span>'],
  ['our own wrapper typed as text', '<span>x</span>', '<span>&lt;span&gt;x&lt;/span&gt;</span>'],
  ['an entity typed as text', 'буквально &nbsp;', '<span>буквально &amp;nbsp;</span>'],
  ['an escaped bracket typed as text', 'пишем &lt; вместо <', '<span>пишем &amp;lt; вместо &lt;</span>'],
  ['a numeric entity typed as text', '&#39; и &#x27;', '<span>&amp;#39; и &amp;#x27;</span>'],
  ['two pasted lines', 'строка 1\nстрока 2', '<span>строка 1<br>строка 2</span>'],
  ['an unfinished tag at the very end', 'осталось <b', '<span>осталось &lt;b</span>'],
  ['aligned text', 'a  <  b\n  c', '<span>a  &lt;  b<br>  c</span>'],
];

type EditorDom = Pick<typeof commentDom, 'setEditorValue' | 'extractEditorValue'>;

/** An editor on the page. jsdom has no innerText; without tags it is the text content. */
const createEditor = () => {
  const editor = document.createElement('div');
  Object.defineProperty(editor, 'innerText', { get: () => editor.textContent ?? '' });
  return editor;
};

const storeTyped = (dom: EditorDom, typed: string) => {
  const editor = createEditor();
  editor.textContent = typed;
  return dom.extractEditorValue(editor);
};

const reopen = (dom: EditorDom, stored: string) => {
  const editor = createEditor();
  dom.setEditorValue(editor, stored);
  return editor;
};

/** What a person sees of this HTML. */
const shownText = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  return box.textContent;
};

describe('text typed without formatting survives being stored', () => {
  it.each(TYPED_TEXT)('description: %s', (_case, typed, stored) => {
    expect(storeTyped(descriptionDom, typed)).toBe(stored);
    // Read-only dialogs show a description without formatting as text.
    expect(readPlainText(stored)).toBe(typed);
    // The card shows it in the editor itself.
    const editor = reopen(descriptionDom, stored);
    expect(shownText(editor.innerHTML)).toBe(typed);
    expect(descriptionDom.extractEditorValue(editor)).toBe(stored);
  });

  it.each(TYPED_TEXT)('comment: %s', (_case, typed, stored) => {
    const html = storeTyped(commentDom, typed);
    expect(html).toBe(stored);
    // The repository sanitizes what it writes; the feed sanitizes what it shows.
    const saved = sanitizeCommentHtml(html);
    expect(saved).toBe(stored);
    expect(shownText(sanitizeCommentHtml(saved))).toBe(typed);
    expect(getCommentPlainLength(saved)).toBe(typed.replace(/\n/g, '').length);
    const editor = reopen(commentDom, saved);
    expect(shownText(editor.innerHTML)).toBe(typed);
    expect(commentDom.extractEditorValue(editor)).toBe(stored);
  });

  it.each(TYPED_TEXT)('project note: %s', (_case, typed, stored) => {
    const saved = sanitizeProjectActivityContent(storeTyped(descriptionDom, typed));
    expect(saved).toBe(stored);
    expect(shownText(renderRichTextHtml(saved ?? '').__html)).toBe(typed);
    expect(shownText(buildFeedSnippetHtml(saved ?? '', 'quote'))).toBe(typed);
    const editor = reopen(descriptionDom, saved ?? '');
    expect(shownText(editor.innerHTML)).toBe(typed);
    expect(sanitizeProjectActivityContent(descriptionDom.extractEditorValue(editor))).toBe(stored);
  });
});

describe('real formatting is stored as before', () => {
  it.each([
    ['bold', 'до <b>жирно</b> после'],
    ['a list', '<ul><li>раз</li><li>x &lt; 5</li></ul>'],
    ['lines from the editor', 'раз<br>два'],
    ['a picture', 'смотри <img src="https://site.example/a.png" alt="a" style="width: 300px; height: auto;">'],
    ['styled text', '<span style="color: red;">x &lt; 5</span>'],
  ])('%s', (_case, html) => {
    for (const dom of [descriptionDom, commentDom]) {
      const editor = reopen(dom, html);
      expect(editor.innerHTML).toBe(html);
      expect(dom.extractEditorValue(editor)).toBe(html);
    }
  });

  it('a mention', () => {
    const html = '<span class="comment-mention" data-mention-user-id="u1" data-mention-name="Анна" contenteditable="false">@Анна</span>&nbsp;x &lt; 5 &amp; y';
    const editor = reopen(commentDom, html);
    expect(editor.innerHTML).toBe(html);
    expect(commentDom.extractEditorValue(editor)).toBe(html);
  });

  it('a picture added to text with brackets keeps the brackets', () => {
    for (const stored of ['Иван <ivan@firma.example>', '<span>Иван &lt;ivan@firma.example&gt;</span>']) {
      const editor = reopen(descriptionDom, stored);
      const image = document.createElement('img');
      image.src = 'https://site.example/a.png';
      editor.append(image);
      expect(descriptionDom.extractEditorValue(editor))
        .toBe('Иван &lt;ivan@firma.example&gt;<img src="https://site.example/a.png">');
    }
  });
});

describe('line breaks around formatting stay line breaks', () => {
  /** Bolds the first or the last word of an editor that holds one text node. */
  const wrapWord = (editor: HTMLDivElement, word: string, tag: string) => {
    const text = Array.from(editor.childNodes)
      .find((node): node is Text => node instanceof Text && node.data.includes(word));
    if (!text) throw new Error(`No text "${word}"`);
    const range = document.createRange();
    range.setStart(text, text.data.indexOf(word));
    range.setEnd(text, text.data.indexOf(word) + word.length);
    range.surroundContents(document.createElement(tag));
  };
  const editors = [['description', descriptionDom], ['comment', commentDom]] as const;

  it.each(editors)('%s: a word made bold', (_name, dom) => {
    const editor = reopen(dom, '<span>раз<br>два</span>');
    wrapWord(editor, 'два', 'b');
    expect(dom.extractEditorValue(editor)).toBe('раз<br><b>два</b>');
  });

  it.each(editors)('%s: two lines formatted each in its own way', (_name, dom) => {
    const editor = reopen(dom, '<span>Смета<br>Проект</span>');
    wrapWord(editor, 'Смета', 'b');
    wrapWord(editor, 'Проект', 'i');
    expect(dom.extractEditorValue(editor)).toBe('<b>Смета</b><br><i>Проект</i>');
  });

  it.each(editors)('%s: a picture added below', (_name, dom) => {
    const editor = reopen(dom, '<span>раз<br>два</span>');
    const image = document.createElement('img');
    image.src = 'https://site.example/a.png';
    editor.append(image);
    expect(dom.extractEditorValue(editor)).toBe('раз<br>два<img src="https://site.example/a.png">');
  });

  it('comment: a line added by the browser as a paragraph', () => {
    const editor = reopen(commentDom, '<span>раз<br>два &lt; 3</span>');
    const line = document.createElement('div');
    line.textContent = 'три';
    editor.append(line);
    expect(commentDom.extractEditorValue(editor)).toBe('раз<br>два &lt; 3<div>три</div>');
  });

  it('description: the last line erased', () => {
    // Chrome leaves the break before the erased line and an empty <br>.
    const editor = reopen(descriptionDom, 'раз\nдва\n');
    editor.append(document.createElement('br'));
    expect(descriptionDom.extractEditorValue(editor)).toBe('раз<br>два<br><br>');
  });

  it.each(editors)('%s: spacing between blocks is not a line break', (_name, dom) => {
    const html = '<ul>\n<li>раз</li>\n<li>два</li>\n</ul>\n<blockquote>три</blockquote>';
    expect(dom.extractEditorValue(reopen(dom, html))).toBe(html);
  });
});

describe('values stored before the rule', () => {
  it('shows a plain description whose address starts like a tag', () => {
    const stored = 'Иван <i.ivanov@firma.example>, <p.petrov@firma.example>';
    expect(reopen(descriptionDom, stored).textContent).toBe(stored);
    expect(shownText(renderRichTextHtml(stored).__html)).toBe(stored);
  });

  it('opens an old escaped comment as the text it shows', () => {
    expect(reopen(commentDom, 'x &lt; 5 &amp; y').textContent).toBe('x < 5 & y');
    expect(reopen(commentDom, 'пишем &amp;lt; вместо &lt;').textContent).toBe('пишем &lt; вместо <');
  });

  it('leaves an old comment with other ampersands alone', () => {
    expect(reopen(commentDom, 'AT&T &amp; Co').textContent).toBe('AT&T &amp; Co');
    expect(reopen(commentDom, 'A & B').textContent).toBe('A & B');
  });

  it('never decodes a plain description', () => {
    expect(reopen(descriptionDom, 'пишем &lt; и &amp;').textContent).toBe('пишем &lt; и &amp;');
  });
});

describe('comment line breaks', () => {
  it('drops the empty line a browser leaves after Enter', () => {
    const editor = document.createElement('div');
    editor.innerHTML = '<div>Hello</div><div><br></div>';
    Object.defineProperty(editor, 'innerText', { get: () => 'Hello\n\n' });
    expect(commentDom.extractEditorValue(editor)).toBe('Hello');
  });
});

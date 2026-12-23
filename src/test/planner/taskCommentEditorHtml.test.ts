import { describe, expect, it } from 'vitest';
import {
  normalizeTaskCommentEditorHtml,
  normalizeTaskCommentPlainText,
} from '@/features/planner/lib/taskCommentEditorHtml';

describe('taskCommentEditorHtml', () => {
  it('normalizes non-breaking spaces in plain text', () => {
    expect(normalizeTaskCommentPlainText('hello\u00a0world')).toBe('hello world');
  });

  it('removes trailing empty paragraph blocks added by contenteditable', () => {
    expect(normalizeTaskCommentEditorHtml('<div>Hello</div><div><br></div>')).toBe('Hello');
  });

  it('preserves an intentional blank line between paragraphs', () => {
    expect(
      normalizeTaskCommentEditorHtml('<div>Hello</div><div><br></div><div>World</div>'),
    ).toBe('Hello<br><br>World');
  });

  it.each([
    ['a space between two formatted words', '<b>Смета</b> <i>Проект</i>'],
    ['a line break between two formatted lines', '<b>Смета</b>\n<i>Проект</i>'],
    [
      'the space between two mentions',
      '<span class="comment-mention" data-mention-user-id="u1">@Анна</span>&nbsp;<span class="comment-mention" data-mention-user-id="u2">@Борис</span>',
    ],
  ])('keeps %s', (_case, html) => {
    expect(normalizeTaskCommentEditorHtml(html)).toBe(html);
  });

  it('drops whitespace between paragraphs and at the edges', () => {
    expect(normalizeTaskCommentEditorHtml(' <div>Hello</div>\n<div>World</div> ')).toBe('Hello<br>World');
    expect(normalizeTaskCommentEditorHtml('&nbsp;<b>Смета</b>\n')).toBe('<b>Смета</b>');
  });
});

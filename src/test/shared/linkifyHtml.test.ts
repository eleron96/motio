import { describe, expect, it } from 'vitest';
import { linkifyHtml } from '@/shared/lib/linkifyHtml';
import { sanitizeCommentHtml } from '@/infrastructure/tasks/taskCommentsRepository';

const linksIn = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = linkifyHtml(html);
  return Array.from(box.querySelectorAll('a')).map((link) => link.getAttribute('href'));
};

const textOf = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return box.textContent;
};

describe('linkifyHtml', () => {
  it('makes an address a link that opens in a new tab', () => {
    expect(linkifyHtml('see https://plans.example/a today')).toBe(
      'see <a href="https://plans.example/a" target="_blank" rel="noopener noreferrer">https://plans.example/a</a> today',
    );
  });

  it.each([
    ['a full stop', 'Look: https://a.example/b.', 'https://a.example/b'],
    ['a comma', 'https://a.example/b, then call', 'https://a.example/b'],
    ['brackets around it', '(https://a.example/b)', 'https://a.example/b'],
    ['brackets of its own', 'https://a.example/Plan_(2026)', 'https://a.example/Plan_(2026)'],
    ['both kinds of brackets', '(https://a.example/Plan_(2026)).', 'https://a.example/Plan_(2026)'],
    ['quotes', '«https://a.example/b»', 'https://a.example/b'],
    ['a query', 'https://a.example/?q=1&amp;p=2#top', 'https://a.example/?q=1&p=2#top'],
    ['no scheme lower case', 'HTTPS://A.example/b', 'HTTPS://A.example/b'],
    ['Cyrillic', 'http://пример.example/план', 'http://пример.example/план'],
    ['a non-breaking space after it', 'https://a.example/b&nbsp;next', 'https://a.example/b'],
  ])('finds the address with %s', (_name, html, href) => {
    expect(linksIn(html)).toEqual([href]);
  });

  it('links several addresses across lines and formatting', () => {
    const html = '<div>https://a.example\n<b>https://b.example</b></div><ul><li>https://c.example</li></ul>';
    expect(linksIn(html)).toEqual(['https://a.example', 'https://b.example', 'https://c.example']);
    expect(textOf(linkifyHtml(html))).toBe(textOf(html));
  });

  it.each([
    ['plain text'],
    ['a.example/b'],
    ['ftp://a.example'],
    ['javascript:alert(1)'],
    ['data:text/html,x'],
    ['https://'],
    ['https://.'],
    ['<img src="https://a.example/p.png" alt="https://a.example/p.png">'],
    ['<span data-mention-user-id="u1">@https://a.example</span>'],
  ])('makes no link out of %s', (html) => {
    expect(linksIn(html)).toEqual([]);
  });

  // Links are added after the cleaning, so a comment cannot bring its own.
  it('keeps what the cleaning removed out of the comment', () => {
    const html = linkifyHtml(sanitizeCommentHtml(
      '<a href="https://evil.example" onclick="x()">https://good.example</a> https://x.example/"onmouseover="alert(1)',
    ));
    expect(linksIn(html)).toEqual(['https://good.example', 'https://x.example/']);
    expect(html).not.toContain('evil.example');
    const box = document.createElement('div');
    box.innerHTML = html;
    box.querySelectorAll('*').forEach((element) => {
      expect(element.getAttributeNames().filter((name) => name.startsWith('on'))).toEqual([]);
    });
  });
});

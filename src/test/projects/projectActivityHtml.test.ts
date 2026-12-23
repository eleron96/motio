import { describe, expect, it } from 'vitest';
import {
  buildSearchSnippetHtml,
  hasActivityImage,
  stripHtmlForSearch,
} from '@/features/projects/lib/projectActivityHtml';

const normalized = (text: string) => text.replace(/\s+/g, ' ').trim();

describe('searching project notes', () => {
  it('finds text the way it was typed', () => {
    expect(normalized(stripHtmlForSearch('<span>x &lt; 5</span>'))).toBe('x < 5');
    expect(normalized(stripHtmlForSearch('<b>AT&amp;T</b>&nbsp;&quot;Север&quot; it&#39;s &gt; 5')))
      .toBe('AT&T "Север" it\'s > 5');
  });

  it('decodes once, so a typed entity stays what was typed', () => {
    expect(normalized(stripHtmlForSearch('<span>буквально &amp;nbsp; и &amp;lt;</span>')))
      .toBe('буквально &nbsp; и &lt;');
  });

  it('leaves a plain note as it is', () => {
    expect(stripHtmlForSearch('пишем &lt; вместо <')).toBe('пишем &lt; вместо <');
    expect(stripHtmlForSearch('Иван <i.ivanov@firma.example>')).toBe('Иван <i.ivanov@firma.example>');
  });

  it('shows the found text without entities', () => {
    const snippet = buildSearchSnippetHtml('<span>если x &lt; 5, то</span>', 'x < 5');
    const box = document.createElement('div');
    box.innerHTML = snippet ?? '';
    expect(box.textContent).toBe('если x < 5, то');
    expect(box.querySelector('mark')?.textContent).toBe('x < 5');
  });

  it('keeps decoded markup as text in the snippet', () => {
    const typed = '<img src=x onerror=alert(1)><script>alert(1)</script>';
    const stored = `<span>${typed.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
    for (const query of ['alert', '<img', '<script>', 'onerror=alert(1)>']) {
      const box = document.createElement('div');
      box.innerHTML = buildSearchSnippetHtml(stored, query) ?? '';
      expect(box.querySelector('img, script')).toBeNull();
      expect(box.querySelectorAll('*')).toHaveLength(1);
      expect(box.textContent).toBe(typed);
    }
  });
});

describe('hasActivityImage', () => {
  it('sees a picture, not an address that starts like one', () => {
    expect(hasActivityImage('смотри <img src="https://site.example/a.png">')).toBe(true);
    expect(hasActivityImage('Пишите <img.petrov@firma.example>')).toBe(false);
  });
});

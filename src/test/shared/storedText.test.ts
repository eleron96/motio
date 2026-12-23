import { describe, expect, it } from 'vitest';
import {
  decodeTextEntities,
  hasRichTags,
  readEscapedText,
  readPlainText,
  toStoredText,
} from '@/shared/domain/storedText';

describe('hasRichTags', () => {
  it.each([
    '<strong>bold</strong>',
    'раз<br>два',
    'раз<br/>два',
    'раз<BR />два',
    'конец</p>',
    '<span data-mention-user-id="1">@Анна</span>',
    '<img\nsrc="https://site.example/a.png">',
  ])('sees markup in %j', (value) => {
    expect(hasRichTags(value)).toBe(true);
  });

  it.each([
    '',
    'просто текст',
    'x < 5 > 2',
    'size <200 sq ft>',
    '<script>alert(1)</script>',
    'Иван <i.ivanov@firma.example>',
    '<p.petrov@firma.example>, <s-sidorov@firma.example>',
    'Пишите <b@firma.example>',
    'оборвалось <b',
  ])('sees plain text in %j', (value) => {
    expect(hasRichTags(value)).toBe(false);
  });
});

describe('toStoredText and readPlainText', () => {
  it('keeps text HTML cannot misread as it is', () => {
    for (const text of ['', 'Купить краску', 'A & B', 'A&1', 'R&', 'a > b', 'Иванов&Ко']) {
      expect(toStoredText(text)).toBe(text);
      expect(readPlainText(text)).toBe(text);
    }
  });

  it('wraps and escapes the rest', () => {
    expect(toStoredText('AT&T\nx < 5 & y > "2"')).toBe('<span>AT&amp;T<br>x &lt; 5 &amp; y &gt; "2"</span>');
    expect(readPlainText('<span>AT&amp;T<br>x &lt; 5 &amp; y &gt; "2"</span>')).toBe('AT&T\nx < 5 & y > "2"');
  });

  it('leaves real markup to be read as HTML', () => {
    for (const markup of [
      '<b>жирно</b>',
      '<span>раз</span> два',
      '<span>раз</span><span>два</span>',
      '<span style="color: red;">раз</span>',
      '<span>раз&nbsp;два</span>',
      '<span>раз <b>два</b></span>',
    ]) {
      expect(readPlainText(markup)).toBeNull();
    }
  });
});

describe('entities', () => {
  it('decodes each entity once', () => {
    expect(decodeTextEntities('&lt;b&gt;&nbsp;&quot;x&quot;&#39;&amp;')).toBe('<b> "x"\'&');
    expect(decodeTextEntities('&amp;lt; &amp;amp; &copy;')).toBe('&lt; &amp; &copy;');
  });

  it('reads escaped text only when nothing else starts with an ampersand', () => {
    expect(readEscapedText('x &lt; 5 &amp; y')).toBe('x < 5 & y');
    expect(readEscapedText('без знаков')).toBe('без знаков');
    expect(readEscapedText('AT&T &amp; Co')).toBeNull();
    expect(readEscapedText('A & B')).toBeNull();
    expect(readEscapedText('раз&nbsp;два')).toBeNull();
  });
});

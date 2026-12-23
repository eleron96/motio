import { describe, expect, it } from 'vitest';
import { lineBreaksToTags } from '@/shared/lib/lineBreaksToTags';

describe('lineBreaksToTags', () => {
  it.each([
    ['breaks inside text', 'раз\n<b>два</b>\nтри', 'раз<br><b>два</b><br>три'],
    ['nothing to change', '<b>раз</b><br>два', '<b>раз</b><br>два'],
    // Pasted from another program: the breaks only lay out its source.
    ['between list items', '<ul>\n<li>раз</li>\n<li>два</li>\n</ul>', '<ul>\n<li>раз</li>\n<li>два</li>\n</ul>'],
    ['between paragraphs', '<p>раз</p>\n<p>два</p>', '<p>раз</p>\n<p>два</p>'],
  ])('%s', (_case, html, expected) => {
    expect(lineBreaksToTags(html)).toBe(expected);
    expect(lineBreaksToTags(expected)).toBe(expected);
  });
});

// How text written by people is stored: task descriptions, comments and
// project notes. One rule for every reader and writer, the phone apps included:
//
// - it has the editor's tags: markup, stored as it is, line breaks as <br>;
// - no tags, but a "<", a line break, or an "&" that HTML could read as an
//   entity ("&copy" needs no semicolon): the escaped text inside
//   <span>…</span>, line breaks as <br>;
// - anything else: plain text, as typed.

// The character after the name matters: <i.ivanov@firma.example> is an address,
// not an <i> tag. A name cut off by the end of the text is not a tag either.
const RICH_TAG_RE = /<\/?(?:b|strong|i|em|u|s|strike|ul|ol|li|blockquote|br|div|p|span|img)[\s/>]/i;

const NEEDS_ESCAPING_RE = /[<\n]|&[a-z#]/i;
const FOREIGN_ENTITY_RE = /&(?!(?:lt|gt|amp);)/;
const TEXT_ENTITY_RE = /&(?:nbsp|lt|gt|quot|#39|amp);/gi;
const TEXT_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&amp;': '&',
};

const PLAIN_OPEN = '<span>';
const PLAIN_CLOSE = '</span>';

/** Whether the stored value is markup rather than plain text. */
export const hasRichTags = (value: string) => RICH_TAG_RE.test(value);

/** Plain text from an editor in its stored form. */
export const toStoredText = (text: string): string => {
  if (!NEEDS_ESCAPING_RE.test(text)) return text;
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
  return `${PLAIN_OPEN}${escaped}${PLAIN_CLOSE}`;
};

/** Entities back to characters, in one pass: "&amp;lt;" becomes "&lt;", not "<". */
export const decodeTextEntities = (html: string): string => (
  html.replace(TEXT_ENTITY_RE, (entity) => TEXT_ENTITIES[entity.toLowerCase()])
);

/** Text whose every "&" begins &lt; &gt; or &amp;, decoded; null for any other text. */
export const readEscapedText = (value: string): string | null => (
  FOREIGN_ENTITY_RE.test(value) ? null : decodeTextEntities(value)
);

/** The text of a value stored without formatting, wrapped or not; null for real markup. */
export const readPlainText = (value: string): string | null => {
  if (!hasRichTags(value)) return value;
  if (!value.startsWith(PLAIN_OPEN) || !value.endsWith(PLAIN_CLOSE)) return null;
  const escaped = value.slice(PLAIN_OPEN.length, -PLAIN_CLOSE.length).replace(/<br>/g, '\n');
  return escaped.includes('<') ? null : readEscapedText(escaped);
};

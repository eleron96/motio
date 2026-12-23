const BLOCK_TAGS = new Set(['DIV', 'P', 'UL', 'OL', 'LI', 'BLOCKQUOTE']);

const isBlock = (node: Node | null) => node instanceof Element && BLOCK_TAGS.has(node.tagName);

/** Indentation of the markup rather than text: "\n" between two blocks. */
const isMarkupSpacing = (text: Text) => (
  text.data.trim() === ''
  && (isBlock(text.previousSibling) || isBlock(text.nextSibling) || /^[UO]L$/.test(text.parentElement?.tagName ?? ''))
);

/**
 * Line breaks inside markup as <br>. The editors keep a break as "\n" and show
 * it (white-space: pre-wrap), but HTML read anywhere else takes "\n" for a space.
 */
export const lineBreaksToTags = (html: string): string => {
  if (!html.includes('\n')) return html;
  const { content } = Object.assign(document.createElement('template'), { innerHTML: html });
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  texts
    .filter((text) => text.data.includes('\n') && !isMarkupSpacing(text))
    .forEach((text) => {
      const [first, ...rest] = text.data.split('\n');
      text.replaceWith(first, ...rest.flatMap((line) => [document.createElement('br'), line]));
    });
  const box = document.createElement('div');
  box.append(content);
  return box.innerHTML;
};

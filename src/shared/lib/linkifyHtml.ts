const URL_PATTERN = /https?:\/\/[^\s<>"]+/gi;
const CLOSING_BRACKETS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

const count = (text: string, char: string) => text.split(char).length - 1;

/** "https://a.example/b)." → "https://a.example/b": the sentence's own punctuation is not the address. */
const trimUrl = (raw: string): string => {
  let url = raw;
  while (url) {
    const last = url[url.length - 1];
    const opening = CLOSING_BRACKETS[last];
    const unpaired = opening !== undefined && count(url, last) > count(url, opening);
    if (!unpaired && !/[.,;:!?'’”»…]/.test(last)) break;
    url = url.slice(0, -1);
  }
  return url;
};

const isWebAddress = (url: string): boolean => {
  try {
    return Boolean(new URL(url).hostname);
  } catch {
    return false;
  }
};

const createLink = (url: string): HTMLAnchorElement => {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = url;
  return link;
};

/** The text with its addresses as links, or null when it has none. */
const splitByLinks = (text: string): Array<string | HTMLAnchorElement> | null => {
  const parts: Array<string | HTMLAnchorElement> = [];
  let end = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0]);
    if (!isWebAddress(url)) continue;
    parts.push(text.slice(end, match.index), createLink(url));
    end = match.index + url.length;
  }
  return parts.length > 0 ? [...parts, text.slice(end)] : null;
};

/**
 * Web addresses in already sanitized HTML as links that open in a new tab. For
 * display only: the stored text and the editor keep the plain address. Only
 * http and https, and the link always shows the very address it opens.
 */
export const linkifyHtml = (html: string): string => {
  if (!/https?:\/\//i.test(html)) return html;
  const { content } = Object.assign(document.createElement('template'), { innerHTML: html });
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  texts
    .filter((text) => !text.parentElement?.closest('a, [data-mention-user-id]'))
    .forEach((text) => {
      const parts = splitByLinks(text.data);
      if (parts) text.replaceWith(...parts);
    });
  const box = document.createElement('div');
  box.append(content);
  return box.innerHTML;
};

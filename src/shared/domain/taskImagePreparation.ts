/**
 * What happens to a picture before it is uploaded to a description, a comment
 * or a subtask. Photos are redrawn as a JPEG in the browser: they get small
 * enough, stand upright everywhere, and leave behind the place and the phone
 * they were taken with. Screenshots (PNG) and anything that may move or be
 * transparent go up untouched, since a JPEG would spoil them.
 *
 * Only the rules live here; the drawing is in shared/lib/prepareTaskImage. The
 * phone apps are to size elongated pictures by the same rule.
 */

/** Same cap as the task-media upload function; checked on the file as it goes up. */
export const MAX_TASK_IMAGE_BYTES = 5 * 1024 * 1024;

/** How much of the file `planTaskImage` needs to see. */
export const TASK_IMAGE_HEAD_BYTES = 64 * 1024;

const MAX_SIDE = 2048;
/** From here on a picture is a long page or a panorama. */
const ELONGATED_RATIO = 2.5;
/** Safari on a phone draws nothing on a canvas past 4096 × 4096; rounding needs a little room. */
const MAX_PIXELS = 16_700_000;
/** Past this side Firefox draws nothing either. */
const MAX_CANVAS_SIDE = 32_000;

export type TaskImageErrorReason = 'too-large' | 'heic' | 'unreadable';

/** The picture cannot be uploaded, for a reason worth telling the person. */
export class TaskImageError extends Error {
  readonly reason: TaskImageErrorReason;

  constructor(reason: TaskImageErrorReason) {
    super(`Task image rejected: ${reason}`);
    this.name = 'TaskImageError';
    this.reason = reason;
  }
}

interface NamedFile {
  type: string;
  name: string;
}

/** Some systems know nothing about HEIC and hand the file over without a type. */
const isUntypedHeic = (file: NamedFile) => file.type === '' && /\.hei[cf]$/i.test(file.name);

export const isTaskImageFile = (file: NamedFile): boolean => (
  file.type.startsWith('image/') || isUntypedHeic(file)
);

const textAt = (head: Uint8Array, start: number, end: number) => (
  Array.from(head.subarray(start, end), (code) => String.fromCharCode(code)).join('')
);

const u32At = (head: Uint8Array, start: number) => (
  ((head[start] << 24) | (head[start + 1] << 16) | (head[start + 2] << 8) | head[start + 3]) >>> 0
);

const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'];

/** The four-letter brands of an ISO media file (HEIC, AVIF); empty for anything else. */
const mediaBrands = (head: Uint8Array): string[] => {
  if (textAt(head, 4, 8) !== 'ftyp') return [];
  const end = Math.min(u32At(head, 0), head.length);
  const brands: string[] = [];
  for (let start = 8; start + 4 <= end; start += 4) brands.push(textAt(head, start, start + 4));
  return brands;
};

type ImageKind = 'jpeg' | 'heic' | 'webp' | 'avif' | 'other';

/** By content first: a screenshot saved as .jpg is still a screenshot. */
const imageKind = (file: NamedFile, head: Uint8Array): ImageKind => {
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (textAt(head, 1, 4) === 'PNG' || textAt(head, 0, 4) === 'GIF8') return 'other';
  if (textAt(head, 0, 4) === 'RIFF' && textAt(head, 8, 12) === 'WEBP') return 'webp';
  const brands = mediaBrands(head);
  if (brands.includes('avif') || brands.includes('avis')) return 'avif';
  if (brands.some((brand) => HEIC_BRANDS.includes(brand))) return 'heic';

  if (/^image\/(jpe?g|pjpeg)$/i.test(file.type)) return 'jpeg';
  if (/^image\/hei[cf]$/i.test(file.type) || isUntypedHeic(file)) return 'heic';
  return 'other';
};

/** The header says outright: one frame, no transparency. */
const isPlainWebp = (head: Uint8Array): boolean => {
  const format = textAt(head, 12, 16);
  if (format === 'VP8 ') return true;
  // Extended format: flags for transparency (0x10) and animation (0x02).
  // Lossless (VP8L) only hints at transparency, so it is left alone.
  return format === 'VP8X' && head.length > 20 && (head[20] & 0x12) === 0;
};

/** One frame, and the whole description of the picture names no transparency layer. */
const isPlainAvif = (head: Uint8Array): boolean => {
  const brands = mediaBrands(head);
  if (brands.includes('avis') || brands.includes('msf1')) return false;
  let start = 0;
  while (start + 8 <= head.length) {
    const size = u32At(head, start);
    if (size < 8) return false;
    if (textAt(head, start + 4, start + 8) === 'meta') {
      if (start + size > head.length) return false;
      const description = textAt(head, start, start + size);
      return !['auxC', 'auxl', 'iovl'].some((mark) => description.includes(mark));
    }
    start += size;
  }
  return false;
};

export type TaskImagePlan = 'as-is' | 'redraw' | 'redraw-heic';

/** `head` — the first TASK_IMAGE_HEAD_BYTES of the file (empty if they could not be read). */
export const planTaskImage = (file: NamedFile, head: Uint8Array): TaskImagePlan => {
  switch (imageKind(file, head)) {
    case 'jpeg':
      return 'redraw';
    case 'heic':
      return 'redraw-heic';
    case 'webp':
      return isPlainWebp(head) ? 'redraw' : 'as-is';
    case 'avif':
      return isPlainAvif(head) ? 'redraw' : 'as-is';
    default:
      return 'as-is';
  }
};

/**
 * Size to redraw a photo at: the long side down to 2048, never up. For an
 * elongated picture that would leave text unreadable, so there the short side
 * is held to 2048 instead, as far as a phone's canvas allows.
 */
export const taskImageSize = (width: number, height: number): { width: number; height: number } => {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const limited = long / short >= ELONGATED_RATIO ? short : long;
  const scale = Math.min(
    1,
    MAX_SIDE / limited,
    Math.sqrt(MAX_PIXELS / (width * height)),
    MAX_CANVAS_SIDE / long,
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

export const jpegFileName = (name: string): string => (
  `${name.replace(/\.[^.]*$/, '') || 'image'}.jpg`
);

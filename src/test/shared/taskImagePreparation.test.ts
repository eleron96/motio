import { describe, expect, it } from 'vitest';
import {
  isTaskImageFile,
  jpegFileName,
  planTaskImage,
  taskImageSize,
} from '@/shared/domain/taskImagePreparation';

const ascii = (value: string) => Array.from(value, (char) => char.charCodeAt(0));
const u32 = (value: number) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const bytes = (...parts: Array<number[] | string>) => (
  new Uint8Array(parts.flatMap((part) => (typeof part === 'string' ? ascii(part) : part)))
);
const box = (type: string, ...parts: Array<number[] | string>): number[] => {
  const body = Array.from(bytes(...parts));
  return [...u32(body.length + 8), ...ascii(type), ...body];
};

const JPEG = bytes([0xff, 0xd8, 0xff, 0xe1], 'Exif');
const PNG = bytes([0x89], 'PNG\r\n', [0x1a, 0x0a]);
const GIF = bytes('GIF89a');
const HEIC = bytes(box('ftyp', 'heic', u32(0), 'mif1', 'heic'));
const webp = (chunk: string, ...rest: Array<number[] | string>) => (
  bytes('RIFF', u32(0), 'WEBP', chunk, u32(10), ...rest)
);
const avif = (brands: string[], ...boxes: number[][]) => (
  bytes(box('ftyp', brands[0], u32(0), ...brands), ...boxes)
);
const plainMeta = box('meta', u32(0), box('iprp', box('ipco', box('av1C', u32(0)))));

const file = (type: string, name = 'photo') => ({ type, name });

describe('planTaskImage', () => {
  it('redraws every JPEG, whatever its size', () => {
    expect(planTaskImage(file('image/jpeg', 'photo.jpg'), JPEG)).toBe('redraw');
    // Nothing recognisable in the header: the declared type decides.
    expect(planTaskImage(file('image/jpeg', 'photo.jpg'), new Uint8Array())).toBe('redraw');
  });

  it('redraws HEIC and HEIF, recognised by type, by content or by name', () => {
    expect(planTaskImage(file('image/heic'), HEIC)).toBe('redraw-heic');
    expect(planTaskImage(file('image/heif'), new Uint8Array())).toBe('redraw-heic');
    expect(planTaskImage(file('', 'IMG_0001.HEIC'), new Uint8Array())).toBe('redraw-heic');
    expect(planTaskImage(file('', 'IMG_0001.heif'), new Uint8Array())).toBe('redraw-heic');
    // An iPhone photo saved under a .jpg name.
    expect(planTaskImage(file('image/jpeg', 'IMG_0001.jpg'), HEIC)).toBe('redraw-heic');
  });

  it('leaves PNG, GIF and the rest alone', () => {
    expect(planTaskImage(file('image/png'), PNG)).toBe('as-is');
    expect(planTaskImage(file('image/gif'), GIF)).toBe('as-is');
    expect(planTaskImage(file('image/bmp'), bytes('BM'))).toBe('as-is');
    expect(planTaskImage(file('image/tiff'), new Uint8Array())).toBe('as-is');
    expect(planTaskImage(file('image/svg+xml'), bytes('<svg'))).toBe('as-is');
  });

  it('goes by the content when the name lies', () => {
    expect(planTaskImage(file('image/jpeg', 'screenshot.jpg'), PNG)).toBe('as-is');
    expect(planTaskImage(file('image/jpeg', 'sticker.jpg'), webp('VP8L', [0x2f]))).toBe('as-is');
    expect(planTaskImage(file('image/png', 'photo.png'), JPEG)).toBe('redraw');
  });

  it('redraws WebP only when the header rules out animation and transparency', () => {
    const type = file('image/webp');
    expect(planTaskImage(type, webp('VP8 ', [0, 0]))).toBe('redraw');
    expect(planTaskImage(type, webp('VP8X', [0x08, 0, 0, 0]))).toBe('redraw');
    expect(planTaskImage(type, webp('VP8X', [0x10, 0, 0, 0]))).toBe('as-is'); // alpha
    expect(planTaskImage(type, webp('VP8X', [0x02, 0, 0, 0]))).toBe('as-is'); // animation
    expect(planTaskImage(type, webp('VP8X'))).toBe('as-is'); // cut short
    expect(planTaskImage(type, webp('VP8L', [0x2f, 0, 0, 0, 0]))).toBe('as-is'); // its alpha bit is only a hint
    expect(planTaskImage(type, new Uint8Array())).toBe('as-is');
  });

  it('redraws AVIF only when the header rules out animation and transparency', () => {
    const type = file('image/avif');
    expect(planTaskImage(type, avif(['avif', 'mif1'], plainMeta))).toBe('redraw');
    expect(planTaskImage(type, avif(['avis', 'avif'], plainMeta))).toBe('as-is');
    expect(planTaskImage(type, avif(['avif', 'msf1'], plainMeta))).toBe('as-is');
    expect(planTaskImage(type, avif(['avif'], box('meta', u32(0), box('iref', box('auxl', u32(0))))))).toBe('as-is');
    expect(planTaskImage(type, avif(['avif'], box('meta', u32(0), box('iinf', 'iovl'))))).toBe('as-is');
    // No description of the picture in what was read, or not all of it.
    expect(planTaskImage(type, avif(['avif']))).toBe('as-is');
    expect(planTaskImage(type, avif(['avif'], plainMeta).slice(0, -4))).toBe('as-is');
    expect(planTaskImage(type, avif(['avif'], [...u32(0), ...ascii('free')]))).toBe('as-is');
    expect(planTaskImage(type, new Uint8Array())).toBe('as-is');
  });
});

describe('isTaskImageFile', () => {
  it('takes images by type, and HEIC by name when the system gives no type', () => {
    expect(isTaskImageFile(file('image/png', 'shot.png'))).toBe(true);
    expect(isTaskImageFile(file('', 'IMG_0001.HEIC'))).toBe(true);
    expect(isTaskImageFile(file('', 'notes'))).toBe(false);
    expect(isTaskImageFile(file('application/pdf', 'scan.heic'))).toBe(false);
  });
});

describe('taskImageSize', () => {
  it('brings the long side of an ordinary photo down to 2048', () => {
    expect(taskImageSize(4032, 3024)).toEqual({ width: 2048, height: 1536 });
    expect(taskImageSize(3024, 4032)).toEqual({ width: 1536, height: 2048 });
    expect(taskImageSize(1206, 2622)).toEqual({ width: 942, height: 2048 });
  });

  it('never enlarges', () => {
    expect(taskImageSize(640, 480)).toEqual({ width: 640, height: 480 });
    expect(taskImageSize(1, 1)).toEqual({ width: 1, height: 1 });
  });

  it('keeps the text of a long page readable: from 2.5 to 1 the short side counts', () => {
    expect(taskImageSize(1206, 9000)).toEqual({ width: 1206, height: 9000 });
    expect(taskImageSize(4000, 10000)).toEqual({ width: 2048, height: 5120 });
    expect(taskImageSize(3999, 9990)).toEqual({ width: 820, height: 2048 });
  });

  it('stays within what a phone browser can draw, however extreme the picture', () => {
    for (const [width, height] of [[16382, 3628], [3000, 60000], [8000, 65000], [65000, 30], [2048, 9000]]) {
      const size = taskImageSize(width, height);
      expect(size.width * size.height).toBeLessThanOrEqual(4096 * 4096);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(32767);
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(1);
    }
    const panorama = taskImageSize(16382, 3628);
    expect(panorama.width / panorama.height).toBeCloseTo(16382 / 3628, 2);
  });
});

describe('jpegFileName', () => {
  it('gives the name a .jpg extension', () => {
    expect(jpegFileName('IMG_0001.HEIC')).toBe('IMG_0001.jpg');
    expect(jpegFileName('stairs.v2.jpeg')).toBe('stairs.v2.jpg');
    expect(jpegFileName('stairs')).toBe('stairs.jpg');
    expect(jpegFileName('.heic')).toBe('image.jpg');
    expect(jpegFileName('')).toBe('image.jpg');
  });
});

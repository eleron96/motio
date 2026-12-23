import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TASK_IMAGE_BYTES } from '@/shared/domain/taskImagePreparation';
import { prepareTaskImage } from '@/shared/lib/prepareTaskImage';

/**
 * jsdom neither decodes pictures nor draws on a canvas, so both ends are stand-ins
 * here: what is under test is which files are redrawn, at what size, what is
 * uploaded in the end and what is let go of.
 */

const canvas = {
  drawn: [] as Array<{ source: unknown; width: number; height: number }>,
  qualities: [] as number[],
  sizeAt: (_quality: number) => 1000,
};
const image = { decodes: true, width: 4032, height: 3024 };

const fileOf = (name: string, type: string, size = 1000) => {
  const file = new File(['original'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

const bitmaps: Array<{ close: ReturnType<typeof vi.fn> }> = [];
const createBitmap = vi.fn(async (_file: Blob, _options?: ImageBitmapOptions) => {
  const bitmap = { width: 4032, height: 3024, close: vi.fn() };
  bitmaps.push(bitmap);
  return bitmap;
});

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = image.width;
  naturalHeight = image.height;
  set src(_value: string) {
    queueMicrotask(() => (image.decodes ? this.onload?.() : this.onerror?.()));
  }
}

beforeEach(() => {
  canvas.drawn = [];
  canvas.qualities = [];
  canvas.sizeAt = () => 1000;
  image.decodes = true;
  bitmaps.length = 0;
  createBitmap.mockClear();
  vi.stubGlobal('createImageBitmap', createBitmap);
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: vi.fn(() => 'blob:picture'),
    revokeObjectURL: vi.fn(),
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    fillRect: () => undefined,
    drawImage: (source: unknown, _x: number, _y: number, width: number, height: number) => {
      canvas.drawn.push({ source, width, height });
    },
  }) as unknown as RenderingContext);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function toBlob(callback, type, quality) {
    canvas.qualities.push(quality as number);
    callback(new Blob([new Uint8Array(canvas.sizeAt(quality as number))], { type }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('prepareTaskImage', () => {
  it('redraws a photo upright, at most 2048 on its long side, as a .jpg', async () => {
    const photo = fileOf('IMG_0001.JPEG', 'image/jpeg');
    const prepared = await prepareTaskImage(photo);

    expect(createBitmap).toHaveBeenCalledWith(photo, { imageOrientation: 'from-image' });
    expect(canvas.drawn).toEqual([{ source: bitmaps[0], width: 2048, height: 1536 }]);
    expect(prepared).not.toBe(photo);
    expect({ name: prepared.name, type: prepared.type }).toEqual({ name: 'IMG_0001.jpg', type: 'image/jpeg' });
    expect(bitmaps[0].close).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['shot.png', 'image/png'],
    ['party.gif', 'image/gif'],
    ['unknown.webp', 'image/webp'],
    ['unknown.avif', 'image/avif'],
  ])('sends %s untouched', async (name, type) => {
    const file = fileOf(name, type);

    expect(await prepareTaskImage(file)).toBe(file);
    expect(createBitmap).not.toHaveBeenCalled();
    expect(canvas.drawn).toEqual([]);
  });

  it('opens a photo through <img> where createImageBitmap is missing or cannot', async () => {
    createBitmap.mockRejectedValueOnce(new TypeError('from-image is not a valid value'));
    const prepared = await prepareTaskImage(fileOf('IMG_0002.heic', ''));

    expect(prepared.name).toBe('IMG_0002.jpg');
    expect(canvas.drawn).toEqual([{ source: expect.any(FakeImage), width: 2048, height: 1536 }]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:picture');

    vi.stubGlobal('createImageBitmap', undefined);
    expect((await prepareTaskImage(fileOf('IMG_0003.jpg', 'image/jpeg'))).type).toBe('image/jpeg');
  });

  it('checks 5 MB after the redraw: a heavy photo goes through, a heavy PNG does not', async () => {
    const heavy = MAX_TASK_IMAGE_BYTES * 3;
    expect((await prepareTaskImage(fileOf('IMG_0004.jpg', 'image/jpeg', heavy))).size).toBe(1000);

    await expect(prepareTaskImage(fileOf('scan.png', 'image/png', MAX_TASK_IMAGE_BYTES + 1)))
      .rejects.toMatchObject({ reason: 'too-large' });
    const atLimit = fileOf('scan.png', 'image/png', MAX_TASK_IMAGE_BYTES);
    expect(await prepareTaskImage(atLimit)).toBe(atLimit);
  });

  it('lowers the quality of a long picture that comes out over 5 MB before giving up', async () => {
    canvas.sizeAt = (quality) => (quality > 0.8 ? MAX_TASK_IMAGE_BYTES + 1 : 3000);
    expect((await prepareTaskImage(fileOf('panorama.jpg', 'image/jpeg'))).size).toBe(3000);
    expect(canvas.qualities).toHaveLength(2);

    canvas.sizeAt = () => MAX_TASK_IMAGE_BYTES + 1;
    await expect(prepareTaskImage(fileOf('panorama.jpg', 'image/jpeg'))).rejects.toMatchObject({ reason: 'too-large' });
  });

  it('refuses a photo this browser cannot open instead of sending the original', async () => {
    createBitmap.mockRejectedValue(new DOMException('The source image could not be decoded.'));
    image.decodes = false;

    await expect(prepareTaskImage(fileOf('IMG_0005.HEIC', 'image/heic'))).rejects.toMatchObject({ reason: 'heic' });
    await expect(prepareTaskImage(fileOf('broken.jpg', 'image/jpeg'))).rejects.toMatchObject({ reason: 'unreadable' });
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    createBitmap.mockReset();
    createBitmap.mockImplementation(async () => {
      const bitmap = { width: 4032, height: 3024, close: vi.fn() };
      bitmaps.push(bitmap);
      return bitmap;
    });
  });

  it('refuses a photo the canvas gives nothing back for, and still lets go of it', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback) => callback(null));

    await expect(prepareTaskImage(fileOf('IMG_0006.jpg', 'image/jpeg'))).rejects.toMatchObject({ reason: 'unreadable' });
    expect(bitmaps[0].close).toHaveBeenCalledTimes(1);
  });

  it('opens one photo at a time: ten at once would not fit in a phone\'s memory', async () => {
    let open = 0;
    let mostOpen = 0;
    createBitmap.mockImplementation(async () => {
      open += 1;
      mostOpen = Math.max(mostOpen, open);
      const bitmap = { width: 4032, height: 3024, close: vi.fn(() => { open -= 1; }) };
      bitmaps.push(bitmap);
      return bitmap;
    });

    const prepared = await Promise.all(
      ['a.jpg', 'b.jpg', 'c.jpg'].map((name) => prepareTaskImage(fileOf(name, 'image/jpeg'))),
    );
    expect(prepared.map((file) => file.name)).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(mostOpen).toBe(1);
  });

  it('a photo that fails does not hold up the next one', async () => {
    createBitmap.mockRejectedValueOnce(new Error('damaged'));
    image.decodes = false;
    const failed = prepareTaskImage(fileOf('broken.jpg', 'image/jpeg'));
    const next = prepareTaskImage(fileOf('fine.jpg', 'image/jpeg'));

    await expect(failed).rejects.toMatchObject({ reason: 'unreadable' });
    expect((await next).name).toBe('fine.jpg');
  });
});

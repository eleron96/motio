import {
  MAX_TASK_IMAGE_BYTES,
  TASK_IMAGE_HEAD_BYTES,
  TaskImageError,
  jpegFileName,
  planTaskImage,
  taskImageSize,
} from '@/shared/domain/taskImagePreparation';

/**
 * An ordinary photo is far below the 5 MB cap at the first quality. Only a very
 * long one, which keeps more pixels, may need the lower ones.
 */
const JPEG_QUALITIES = [0.85, 0.7, 0.5];

interface OpenPicture {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

const readHead = async (file: File): Promise<Uint8Array> => {
  try {
    return new Uint8Array(await file.slice(0, TASK_IMAGE_HEAD_BYTES).arrayBuffer());
  } catch {
    return new Uint8Array();
  }
};

const openAsBitmap = async (file: File): Promise<OpenPicture> => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
};

const openAsElement = (file: File): Promise<OpenPicture> => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const release = () => URL.revokeObjectURL(url);
  const image = new Image();
  image.onload = () => resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight, release });
  image.onerror = () => {
    release();
    reject(new Error('Image load failed'));
  };
  image.src = url;
});

/** Both ways turn the photo upright. Older browsers lack the first, or its option. */
const openPicture = async (file: File): Promise<OpenPicture> => {
  try {
    return await openAsBitmap(file);
  } catch {
    return openAsElement(file);
  }
};

const encodeJpeg = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> => (
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas toBlob failed'))),
      'image/jpeg',
      quality,
    );
  })
);

const drawAsJpeg = async (picture: OpenPicture): Promise<Blob> => {
  const { width, height } = taskImageSize(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  try {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas context unavailable');
    // A HEIC cut-out may be transparent, and a JPEG would show that as black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture.source, 0, 0, width, height);

    let blob = await encodeJpeg(canvas, JPEG_QUALITIES[0]);
    for (const quality of JPEG_QUALITIES.slice(1)) {
      if (blob.size <= MAX_TASK_IMAGE_BYTES) break;
      blob = await encodeJpeg(canvas, quality);
    }
    return blob;
  } finally {
    // Safari holds on to a canvas's memory until its size is taken away.
    canvas.width = 0;
    canvas.height = 0;
  }
};

const redraw = async (file: File): Promise<File> => {
  const picture = await openPicture(file);
  try {
    const blob = await drawAsJpeg(picture);
    return new File([blob], jpegFileName(file.name), { type: 'image/jpeg' });
  } finally {
    picture.release();
  }
};

let lastRedraw: Promise<unknown> = Promise.resolve();

/** One at a time: ten phone photos opened together take half a gigabyte of memory. */
const redrawInTurn = (file: File): Promise<File> => {
  const run = lastRedraw.then(() => redraw(file));
  lastRedraw = run.catch(() => undefined);
  return run;
};

/**
 * The file to upload in place of `file` (the same one when there is nothing to
 * do). Throws TaskImageError when it cannot go up: a photo that will not open
 * is refused rather than sent with its location still inside.
 */
export const prepareTaskImage = async (file: File): Promise<File> => {
  const plan = planTaskImage(file, await readHead(file));
  let prepared = file;
  if (plan !== 'as-is') {
    try {
      prepared = await redrawInTurn(file);
    } catch {
      throw new TaskImageError(plan === 'redraw-heic' ? 'heic' : 'unreadable');
    }
  }
  if (prepared.size > MAX_TASK_IMAGE_BYTES) throw new TaskImageError('too-large');
  return prepared;
};

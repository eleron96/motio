import { describe, expect, it } from 'vitest';
import {
  MAX_SUBTASK_IMAGES,
  appendSubtaskImages,
  parseTaskSubtaskImages,
  selectSubtaskImageFiles,
} from '@/shared/domain/taskSubtaskImages';
import { pastedImageFiles } from '@/features/planner/lib/pastedImageFiles';

const ref = (id: string) => ({ id, token: `t-${id}` });
const file = (type: string, size = 1000, name = 'shot.png') => ({ type, size, name });

describe('taskSubtaskImages', () => {
  it('reads only well-formed references from the column, once each', () => {
    expect(parseTaskSubtaskImages(null)).toEqual([]);
    expect(parseTaskSubtaskImages('[]')).toEqual([]);
    expect(parseTaskSubtaskImages([
      ref('a'),
      { id: 'b' },
      { id: '', token: 'x' },
      'https://example.com/a.png',
      { ...ref('a'), extra: 1 },
      ref('c'),
    ])).toEqual([ref('a'), ref('c')]);
  });

  it('appends without repeats and never past the cap', () => {
    expect(appendSubtaskImages([ref('a')], [ref('a'), ref('b')])).toEqual([ref('a'), ref('b')]);
    const full = Array.from({ length: MAX_SUBTASK_IMAGES }, (_, index) => ref(`m${index}`));
    expect(appendSubtaskImages(full, [ref('extra')])).toEqual(full);
  });

  it('picks image files that fit, counting pictures already there and uploading', () => {
    const selection = selectSubtaskImageFiles(
      [file('image/png'), file('application/pdf'), file('', 1000, 'IMG_0001.HEIC'), file('image/webp')],
      MAX_SUBTASK_IMAGES - 3,
      1,
    );
    expect(selection.accepted.map((item) => item.name)).toEqual(['shot.png', 'IMG_0001.HEIC']);
    expect(selection.overLimit).toBe(1);
  });
});

describe('pastedImageFiles', () => {
  const clipboard = (text: string, files: Array<{ type: string; name: string }>) => ({
    getData: (type: string) => (type === 'text/plain' ? text : ''),
    items: files.map((item) => ({ kind: 'file', type: item.type, getAsFile: () => item })),
    files: [],
  }) as unknown as DataTransfer;

  it('takes a pasted screenshot', () => {
    const shot = file('image/png');
    expect(pastedImageFiles(clipboard('', [shot]))).toEqual([shot]);
  });

  it('takes a copied HEIC photo the system gives no type for, and no other untyped file', () => {
    const photo = file('', 1000, 'IMG_0001.HEIC');
    expect(pastedImageFiles(clipboard('', [photo, file('', 1000, 'folder')]))).toEqual([photo]);
  });

  it('leaves a paste that carries text alone, even with a rendered image attached', () => {
    expect(pastedImageFiles(clipboard('A1\tB1', [file('image/png')]))).toEqual([]);
    expect(pastedImageFiles(clipboard('', [file('text/html')]))).toEqual([]);
    expect(pastedImageFiles(null)).toEqual([]);
  });
});

describe('buildSubtaskInsertRows', () => {
  it('gives every row the same columns, so a subtask without pictures next to one with pictures is not written as NULL', async () => {
    const { buildSubtaskInsertRows } = await import('@/shared/domain/taskSubtaskImages');
    const picture = { id: 'media-1', token: 'token-1' };
    const rows = buildSubtaskInsertRows('ws-1', 'task-1', ['With picture', 'Plain', 'Also plain'], [[picture], [], []]);

    expect(rows.map((row) => row.images)).toEqual([[picture], [], []]);
    expect(new Set(rows.map((row) => Object.keys(row).sort().join(','))).size).toBe(1);
    expect(rows.map((row) => row.position)).toEqual([0, 1, 2]);
  });

  it('writes an empty picture list when the form has no pictures at all', async () => {
    const { buildSubtaskInsertRows } = await import('@/shared/domain/taskSubtaskImages');
    expect(buildSubtaskInsertRows('ws-1', 'task-1', ['One', 'Two']).map((row) => row.images)).toEqual([[], []]);
  });
});

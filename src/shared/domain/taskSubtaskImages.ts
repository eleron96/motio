import { isTaskImageFile } from '@/shared/domain/taskImagePreparation';

/**
 * Pictures on a subtask: references to task media (`task_subtasks.images`,
 * migration 0160). The subtask keeps only the media id and its view token;
 * the file itself lives with the description pictures.
 */
export interface TaskSubtaskImage {
  id: string;
  token: string;
}

/** Same cap as the database check on `task_subtasks.images`. */
export const MAX_SUBTASK_IMAGES = 10;

const isImageRef = (value: unknown): value is TaskSubtaskImage => (
  typeof value === 'object'
  && value !== null
  && typeof (value as { id?: unknown }).id === 'string'
  && typeof (value as { token?: unknown }).token === 'string'
  && (value as { id: string }).id.trim() !== ''
);

/**
 * Reads the column as stored; anything that isn't a well-formed reference is
 * dropped rather than trusted (a row from an older client, the demo store).
 */
export const parseTaskSubtaskImages = (raw: unknown): TaskSubtaskImage[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const images: TaskSubtaskImage[] = [];
  for (const value of raw) {
    if (!isImageRef(value) || seen.has(value.id)) continue;
    seen.add(value.id);
    images.push({ id: value.id, token: value.token });
  }
  return images;
};

/** Appends new pictures, skipping repeats, without going past the cap. */
export const appendSubtaskImages = (
  current: TaskSubtaskImage[],
  added: TaskSubtaskImage[],
): TaskSubtaskImage[] => {
  const merged = [...current];
  for (const image of added) {
    if (merged.length >= MAX_SUBTASK_IMAGES) break;
    if (merged.some((item) => item.id === image.id)) continue;
    merged.push(image);
  }
  return merged;
};

export interface SubtaskImageFileSelection<F extends { type: string; name: string }> {
  accepted: F[];
  /** Files left out because the subtask would go past MAX_SUBTASK_IMAGES. */
  overLimit: number;
}

/**
 * Which picked or pasted files can go onto a subtask that already shows
 * `existingCount` pictures (plus `pendingCount` still uploading). How heavy
 * they are is checked on upload, once a photo has been made smaller.
 */
export const selectSubtaskImageFiles = <F extends { type: string; name: string }>(
  files: F[],
  existingCount: number,
  pendingCount = 0,
): SubtaskImageFileSelection<F> => {
  const valid = files.filter(isTaskImageFile);
  const room = Math.max(0, MAX_SUBTASK_IMAGES - existingCount - pendingCount);
  return {
    accepted: valid.slice(0, room),
    overLimit: Math.max(0, valid.length - room),
  };
};

/**
 * Rows for writing several new subtasks in one request. Every row carries
 * `images`, even an empty list: a bulk insert names the union of the rows'
 * keys as its columns, and a row that lacks one of them gets NULL there, not
 * the column default — one subtask with a picture next to one without would
 * fail the whole insert on `images not null`.
 */
export const buildSubtaskInsertRows = (
  workspaceId: string,
  taskId: string,
  titles: string[],
  images?: TaskSubtaskImage[][],
) => titles.map((title, index) => ({
  workspace_id: workspaceId,
  task_id: taskId,
  title,
  is_done: false,
  done_at: null,
  position: index,
  images: images?.[index] ?? [],
}));

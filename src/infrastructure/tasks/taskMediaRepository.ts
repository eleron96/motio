import { isDemoClientActive, supabase } from '@/shared/lib/supabaseClient';
import { extractTaskMediaIds } from '@/shared/domain/taskMediaIds';
import { parseTaskSubtaskImages, TaskSubtaskImage } from '@/shared/domain/taskSubtaskImages';
import { prepareTaskImage } from '@/shared/lib/prepareTaskImage';

const trimTrailingSlash = (v: string) => v.replace(/\/+$/, '');
const UTF8_HEADER_PREFIX = 'utf8:';

const encodeFileNameHeader = (fileName: string) => {
  const normalized = fileName.trim();
  if (!normalized) return '';
  return `${UTF8_HEADER_PREFIX}${encodeURIComponent(normalized)}`;
};

const resolveSupabaseUrl = () => trimTrailingSlash(
  (import.meta.env.VITE_SUPABASE_URL ?? '').trim(),
);

/** The /demo sandbox has no media storage: nothing can be uploaded there. */
export const isTaskMediaStorageAvailable = (): boolean => !isDemoClientActive();

/** View URL of an uploaded picture — what an <img src> needs. */
export const buildTaskMediaUrl = (image: TaskSubtaskImage): string => (
  `${resolveSupabaseUrl()}/functions/v1/task-media/${encodeURIComponent(image.id)}?token=${encodeURIComponent(image.token)}`
);

/**
 * Uploads an image file to the task-media Supabase Function, photos made
 * smaller and without their location first (prepareTaskImage).
 * Returns the stored media reference (id + view token).
 * Throws a TaskImageError when the picture itself cannot go up, an Error with a
 * human-readable message on any other failure.
 */
export const uploadTaskMediaFile = async (workspaceId: string, file: File): Promise<TaskSubtaskImage> => {
  const wsId = workspaceId.trim();
  if (!wsId) throw new Error('Workspace is not selected.');

  const supabaseUrl = trimTrailingSlash(
    (import.meta.env.VITE_SUPABASE_URL ?? '').trim(),
  );
  if (!supabaseUrl) throw new Error('Upload service is not configured.');

  const picture = await prepareTaskImage(file);

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not authenticated.');

  const res = await fetch(`${supabaseUrl}/functions/v1/task-media`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': picture.type || 'application/octet-stream',
      'X-Workspace-Id': wsId,
      'X-File-Name': encodeFileNameHeader(picture.name),
    },
    body: picture,
  });

  const payload = await res.json().catch(
    () => ({} as { error?: string; id?: string; token?: string }),
  );

  if (!res.ok) throw new Error(payload.error ?? `Upload failed (${res.status})`);
  if (typeof payload.id !== 'string' || typeof payload.token !== 'string') {
    throw new Error('Invalid upload response.');
  }

  return { id: payload.id, token: payload.token };
};

/**
 * Uploads an image file to the task-media Supabase Function.
 * Returns the public download URL (includes a signed token).
 */
export const uploadTaskMedia = async (workspaceId: string, file: File): Promise<string> => (
  buildTaskMediaUrl(await uploadTaskMediaFile(workspaceId, file))
);

/**
 * Deletes a single task-media record (and its Storage blob) via the edge function.
 * Swallows failures by default and returns `false` — callers (task save, task
 * delete) should never be blocked by media GC hiccups.
 */
export const deleteTaskMedia = async (mediaId: string): Promise<boolean> => {
  const id = mediaId.trim();
  if (!id) return false;

  const supabaseUrl = trimTrailingSlash(
    (import.meta.env.VITE_SUPABASE_URL ?? '').trim(),
  );
  if (!supabaseUrl) return false;

  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return false;

    const res = await fetch(
      `${supabaseUrl}/functions/v1/task-media/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      },
    );

    return res.ok;
  } catch (error) {
    console.warn('[taskMedia] delete failed', { mediaId: id, error });
    return false;
  }
};

/**
 * Every picture the subtasks of these tasks show — collected before the tasks
 * are deleted, since the subtasks go with them. On a read failure nothing is
 * collected: the blobs stay rather than risk deleting a live picture.
 */
export const collectSubtaskMediaIds = async (
  workspaceId: string,
  taskIds: string[],
): Promise<string[]> => {
  const wsId = workspaceId.trim();
  const ids = Array.from(new Set(taskIds.filter(Boolean)));
  if (!wsId || ids.length === 0) return [];

  const { data, error } = await supabase
    .from('task_subtasks')
    .select('images')
    .eq('workspace_id', wsId)
    .in('task_id', ids);

  if (error) {
    console.warn('[taskMedia] subtask media lookup failed — keeping blobs', { error });
    return [];
  }

  return Array.from(new Set(
    ((data ?? []) as Array<{ images: unknown }>)
      .flatMap((row) => parseTaskSubtaskImages(row.images).map((image) => image.id)),
  ));
};

/**
 * Server-side orphan check for media GC: keeps only those candidates that no
 * live task description or subtask of the workspace references anymore. The in-memory task list is
 * just a viewport slice — a duplicate task far outside the loaded range may
 * embed the same image, so the DB is the only authority here. Fails closed:
 * on any error the id is treated as referenced and the blob survives.
 */
export const filterOrphanTaskMediaIds = async (
  workspaceId: string,
  candidateIds: string[],
): Promise<string[]> => {
  const wsId = workspaceId.trim();
  const unique = Array.from(new Set(candidateIds.map((id) => id.trim()).filter(Boolean)));
  if (!wsId || unique.length === 0) return [];

  const checks = await Promise.all(unique.map(async (mediaId) => {
    const { data, error } = await supabase
      .from('tasks')
      .select('description')
      .eq('workspace_id', wsId)
      .like('description', `%/task-media/${encodeURIComponent(mediaId)}%`)
      .limit(20);

    if (error) {
      console.warn('[taskMedia] orphan check failed — keeping blob', { mediaId, error });
      return { mediaId, referenced: true };
    }

    // LIKE — грубый префильтр; точным парсером подтверждаем, что найденные
    // описания действительно ссылаются на этот id, а не содержат его подстроку.
    const inDescription = ((data ?? []) as Array<{ description: string | null }>)
      .some((row) => extractTaskMediaIds(row.description).includes(mediaId));
    if (inDescription) return { mediaId, referenced: true };

    // Картинки подзадач (0160): точное совпадение по id внутри jsonb.
    const { data: subtaskRows, error: subtaskError } = await supabase
      .from('task_subtasks')
      .select('id')
      .eq('workspace_id', wsId)
      .contains('images', JSON.stringify([{ id: mediaId }]))
      .limit(1);

    if (subtaskError) {
      console.warn('[taskMedia] subtask orphan check failed — keeping blob', { mediaId, error: subtaskError });
      return { mediaId, referenced: true };
    }

    return { mediaId, referenced: (subtaskRows ?? []).length > 0 };
  }));

  return checks.filter((check) => !check.referenced).map((check) => check.mediaId);
};

export const deleteTaskMediaBatch = async (mediaIds: string[]): Promise<void> => {
  const unique = Array.from(new Set(mediaIds.map((id) => id.trim()).filter(Boolean)));
  if (unique.length === 0) return;
  await Promise.allSettled(unique.map((id) => deleteTaskMedia(id)));
};

// Does anything still show this picture? Asked by `task-media` before it deletes
// a file: a repeat of a series, a copied task or a comment may hold the same link.
//
// Every workspace is searched, not only the picture's own: a description copied
// to another workspace opens the picture by the same address. Only a row id is
// read, never the texts, and the places are asked one by one, so a batch of
// deletions doesn't turn into a burst of parallel scans.
//
// New places that can hold a picture have to be added here.

interface LookupResult {
  data: unknown;
  error: { message: string } | null;
}

interface Lookup extends PromiseLike<LookupResult> {
  like(column: string, pattern: string): Lookup;
  contains(column: string, value: string): Lookup;
  is(column: string, value: null): Lookup;
  limit(count: number): Lookup;
}

/** The part of the Supabase client the check needs. */
interface ReferenceDb {
  from(table: string): { select(columns: string): Lookup };
}

/** `unused` is true only when every place answered, and none of them shows the picture. */
export type TaskMediaUnusedCheck = { unused: true } | { unused: false; error?: string };

/** `mediaId` is `task_media.id` as the database returned it, the form links are written in. */
export const checkTaskMediaUnused = async (
  db: ReferenceDb,
  mediaId: string,
): Promise<TaskMediaUnusedCheck> => {
  const link = `%/task-media/${mediaId}%`;
  const lookups: Array<() => Lookup> = [
    // Subtasks first: the only place with an index for this question.
    () => db.from("task_subtasks").select("id").contains("images", JSON.stringify([{ id: mediaId }])),
    () => db.from("tasks").select("id").like("description", link),
    () => db.from("task_comments").select("id").like("content", link).is("deleted_at", null),
    () => db.from("project_activity").select("id").like("content", link),
  ];

  try {
    for (const lookup of lookups) {
      const { data, error } = await lookup().limit(1);
      if (error) return { unused: false, error: error.message };
      if (!Array.isArray(data)) return { unused: false, error: "Unexpected answer from the database." };
      if (data.length > 0) return { unused: false };
    }
  } catch (error) {
    return { unused: false, error: error instanceof Error ? error.message : String(error) };
  }
  return { unused: true };
};

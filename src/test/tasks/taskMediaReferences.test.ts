import { describe, expect, it } from 'vitest';

import { checkTaskMediaUnused } from '../../../infra/supabase/functions/_shared/taskMediaReferences';

/**
 * The last word before a picture's file is deleted: the server looks at every
 * place that can show it, in every workspace, and keeps the file whenever it is
 * shown somewhere or the answer is not certain.
 */

type Answer = { data: unknown; error: { message: string } | null } | Error;

const MEDIA_ID = '33333333-3333-3333-3333-000000000001';
const EMPTY: Answer = { data: [], error: null };

const fakeDb = (answers: Record<string, Answer> = {}) => {
  const calls: Array<{ table: string; ops: Array<[string, ...unknown[]]> }> = [];
  const db = {
    from: (table: string) => {
      const ops: Array<[string, ...unknown[]]> = [];
      calls.push({ table, ops });
      const builder = {
        select: (columns: string) => { ops.push(['select', columns]); return builder; },
        like: (column: string, pattern: string) => { ops.push(['like', column, pattern]); return builder; },
        contains: (column: string, value: string) => { ops.push(['contains', column, value]); return builder; },
        is: (column: string, value: null) => { ops.push(['is', column, value]); return builder; },
        limit: (count: number) => { ops.push(['limit', count]); return builder; },
        then: (
          onFulfilled: (value: Exclude<Answer, Error>) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) => {
          const answer = answers[table] ?? EMPTY;
          const settled = answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
          return settled.then(onFulfilled, onRejected);
        },
      };
      return builder;
    },
  };
  return { db: db as unknown as Parameters<typeof checkTaskMediaUnused>[0], calls };
};

describe('checkTaskMediaUnused', () => {
  it('lets a picture go when nothing shows it', async () => {
    const { db, calls } = fakeDb();

    expect(await checkTaskMediaUnused(db, MEDIA_ID)).toEqual({ unused: true });
    expect(calls.map((call) => call.table).sort()).toEqual([
      'project_activity',
      'task_comments',
      'task_subtasks',
      'tasks',
    ]);
  });

  it.each([
    ['a task description', 'tasks'],
    ['a subtask', 'task_subtasks'],
    ['a comment', 'task_comments'],
    ['a project note', 'project_activity'],
  ])('keeps a picture %s still shows', async (_place, table) => {
    const { db } = fakeDb({ [table]: { data: [{ id: 'row-1' }], error: null } });

    expect(await checkTaskMediaUnused(db, MEDIA_ID)).toEqual({ unused: false });
  });

  it('asks every workspace, and only for one row id', async () => {
    const { db, calls } = fakeDb();
    await checkTaskMediaUnused(db, MEDIA_ID);

    const opsOf = (table: string) => calls.find((call) => call.table === table)?.ops;
    const link = `%/task-media/${MEDIA_ID}%`;
    expect(opsOf('tasks')).toEqual([['select', 'id'], ['like', 'description', link], ['limit', 1]]);
    expect(opsOf('project_activity')).toEqual([['select', 'id'], ['like', 'content', link], ['limit', 1]]);
    expect(opsOf('task_subtasks')).toEqual([
      ['select', 'id'],
      ['contains', 'images', JSON.stringify([{ id: MEDIA_ID }])],
      ['limit', 1],
    ]);
  });

  it('leaves deleted comments out: they show nothing any more', async () => {
    const { db, calls } = fakeDb();
    await checkTaskMediaUnused(db, MEDIA_ID);

    expect(calls.find((call) => call.table === 'task_comments')?.ops).toEqual([
      ['select', 'id'],
      ['like', 'content', `%/task-media/${MEDIA_ID}%`],
      ['is', 'deleted_at', null],
      ['limit', 1],
    ]);
  });

  it.each(['tasks', 'task_subtasks', 'task_comments', 'project_activity'])(
    'keeps the picture when the %s lookup fails',
    async (table) => {
      const failed = fakeDb({ [table]: { data: null, error: { message: 'statement timeout' } } });
      expect(await checkTaskMediaUnused(failed.db, MEDIA_ID)).toEqual({ unused: false, error: 'statement timeout' });

      const thrown = fakeDb({ [table]: new Error('network down') });
      expect(await checkTaskMediaUnused(thrown.db, MEDIA_ID)).toEqual({ unused: false, error: 'network down' });
    },
  );

  it('keeps the picture when an answer is not a list of rows', async () => {
    const { db } = fakeDb({ tasks: { data: null, error: null } });

    expect(await checkTaskMediaUnused(db, MEDIA_ID)).toMatchObject({ unused: false, error: expect.any(String) });
  });
});

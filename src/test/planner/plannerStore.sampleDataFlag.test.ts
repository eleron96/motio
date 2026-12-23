import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * «Убрать примеры» видна, пока в пространстве осталась хоть одна строка-пример.
 * Задачи-примеры часто удаляют вручную, а проекты, вехи и выдуманные люди
 * остаются: по одним задачам кнопка исчезала, и убрать их разом было нечем.
 *
 * Сервером служит клиент песочницы: заодно видно, что он понимает эти запросы.
 */

const db = vi.hoisted(() => ({ failing: [] as string[], asked: [] as string[] }));

vi.mock('@/shared/lib/supabaseClient', async () => {
  const { demoSupabaseClient } = await import('@/features/demo/lib/demoSupabaseClient');
  const failed = { data: null, error: { message: 'Unavailable' } };
  const failingQuery = {
    select: () => failingQuery,
    eq: () => failingQuery,
    limit: () => failingQuery,
    then: (done: (answer: typeof failed) => unknown) => Promise.resolve(failed).then(done),
  };
  return {
    supabase: {
      ...demoSupabaseClient,
      from: (table: string) => {
        db.asked.push(table);
        return db.failing.includes(table) ? failingQuery : demoSupabaseClient.from(table);
      },
    },
  };
});
vi.mock('@/shared/lib/adminConfig', () => ({ getAdminUserId: () => Promise.resolve(null) }));

import { demoStore } from '@/features/demo/lib/demoDataStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';

const SAMPLE_TABLES = ['tasks', 'projects', 'milestones', 'assignees'];

const addSample = (table: string, workspaceId = demoStore.workspaceId()) => {
  demoStore.table(table).push({ id: `sample-${table}`, workspace_id: workspaceId, is_sample: true });
};
const refresh = () => usePlannerStore.getState().refreshSampleDataFlag(demoStore.workspaceId());
const flag = () => usePlannerStore.getState().hasSampleData;

describe('признак «в пространстве есть примеры»', () => {
  beforeEach(() => {
    demoStore.__reset();
    usePlannerStore.getState().reset();
    db.failing = [];
    db.asked = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it.each(SAMPLE_TABLES)('держится, пока пример остался хотя бы в %s', async (table) => {
    addSample(table);
    await refresh();
    expect(flag()).toBe(true);
    expect([...db.asked].sort()).toEqual([...SAMPLE_TABLES].sort());
  });

  it('снимается, когда примеров нет нигде, даже если они есть в чужом пространстве', async () => {
    usePlannerStore.setState({ hasSampleData: true });
    addSample('projects', 'another-workspace');
    await refresh();
    expect(flag()).toBe(false);
  });

  it.each([true, false])('при сбое остаётся прежним (%s): неизвестно, есть ли примеры', async (previous) => {
    if (previous) addSample('projects');
    await refresh();
    db.failing = ['projects'];
    await refresh();
    expect(flag()).toBe(previous);
  });

  it('ставится и при сбое одной таблицы, если пример нашёлся в другой', async () => {
    db.failing = ['tasks'];
    addSample('milestones');
    await refresh();
    expect(flag()).toBe(true);
  });

  it('верен и там, где стор остаётся в прежнем пространстве', async () => {
    // «Дашборд» данных планера не загружает: переезжает только человек.
    usePlannerStore.setState({ workspaceId: 'previous-workspace' });
    addSample('projects');
    await refresh();
    expect(flag()).toBe(true);

    await usePlannerStore.getState().refreshSampleDataFlag('empty-workspace');
    expect(flag()).toBe(false);
  });

  it('не переезжает в другое пространство вместе с человеком, даже при сбое', async () => {
    addSample('tasks', 'previous-workspace');
    await usePlannerStore.getState().refreshSampleDataFlag('previous-workspace');
    expect(flag()).toBe(true);
    db.failing = SAMPLE_TABLES;
    await refresh();
    expect(flag()).toBe(false);
  });

  it('ответ о прежнем пространстве, пришедший позже, ничего не меняет', async () => {
    addSample('tasks', 'previous-workspace');
    const late = usePlannerStore.getState().refreshSampleDataFlag('previous-workspace');
    await Promise.all([late, refresh()]);
    expect(flag()).toBe(false);
  });

  it('спрашивается заново, когда данные загрузились после сбоя сети', async () => {
    addSample('projects');
    db.failing = SAMPLE_TABLES;
    await refresh();
    expect(flag()).toBe(false);

    db.failing = [];
    await usePlannerStore.getState().loadWorkspaceData(demoStore.workspaceId());
    await vi.waitFor(() => expect(flag()).toBe(true));
  });
});

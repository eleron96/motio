import { describe, expect, it } from 'vitest';

import { renderNotificationPush } from '../../../infra/supabase/functions/_shared/pushPayload';

const link = { taskId: null, workspaceId: 'ws-1', projectId: 'project-1' };

const push = (
  locale: 'ru' | 'en' | 'de',
  type: 'project_milestone_added' | 'project_milestone_moved' | 'project_note_added' | 'project_contacts_changed',
  actorName: string | null = 'Анна',
) => renderNotificationPush(
  locale,
  {
    type,
    actorName,
    taskTitle: type.startsWith('project_milestone') ? 'Сдача АГР' : '',
    commentPreview: null,
    taskStartDate: type.startsWith('project_milestone') ? '2026-12-17' : null,
    projectName: 'Север',
  },
  link,
  'https://motio.example/',
);

describe('push about a tracked project', () => {
  it('names the milestone, its date, the project and who added it', () => {
    expect(push('ru', 'project_milestone_added')).toMatchObject({
      title: 'Новая веха',
      body: 'Анна добавил(а) веху 17 декабря — Сдача АГР в проект «Север»',
    });
    expect(push('ru', 'project_milestone_added', null).body)
      .toBe('Добавлена новая веха 17 декабря — Сдача АГР в проект «Север»');
    expect(push('en', 'project_milestone_added').body)
      .toBe('Анна added a milestone to "Север": December 17 — Сдача АГР');
    expect(push('de', 'project_milestone_added').body)
      .toBe('Анна hat einen Meilenstein zu „Север“ hinzugefügt: 17. Dezember — Сдача АГР');
  });

  it('says where a moved milestone ended up', () => {
    expect(push('ru', 'project_milestone_moved')).toMatchObject({
      title: 'Веха перенесена',
      body: 'Анна перенёс(ла) веху «Сдача АГР» на 17 декабря в проекте «Север»',
    });
    expect(push('ru', 'project_milestone_moved', null).body)
      .toBe('Веха «Сдача АГР» перенесена на 17 декабря в проекте «Север»');
    expect(push('en', 'project_milestone_moved').body)
      .toBe('Анна moved the milestone "Сдача АГР" in "Север" to December 17');
    expect(push('de', 'project_milestone_moved', null).body)
      .toBe('Der Meilenstein „Сдача АГР“ in „Север“ wurde auf den 17. Dezember verschoben');
  });

  it('says a note was added or contacts changed, and in which project', () => {
    expect(push('ru', 'project_note_added')).toMatchObject({
      title: 'Новая заметка',
      body: 'Анна добавил(а) заметку в проекте «Север»',
    });
    expect(push('ru', 'project_note_added', null).body).toBe('Добавлена новая заметка в проекте «Север»');
    expect(push('ru', 'project_contacts_changed')).toMatchObject({
      title: 'Контакты изменены',
      body: 'Анна изменил(а) контакты в проекте «Север»',
    });
    expect(push('en', 'project_contacts_changed', null).body).toBe('The contacts of "Север" were updated');
    expect(push('de', 'project_note_added', null).body).toBe('Neue Notiz in „Север“');
  });

  it('opens the project card, and keeps different kinds of news apart', () => {
    const milestone = push('en', 'project_milestone_added');
    expect(milestone.url).toBe('https://motio.example/app/projects?ws=ws-1&project=project-1');
    expect(milestone.tag).toBe('motio-project-project-1-project_milestone_added');
    expect(push('en', 'project_note_added').tag).not.toBe(milestone.tag);
  });
});

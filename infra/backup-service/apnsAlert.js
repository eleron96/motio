// The words of a native iOS alert: who did it and what it is about — the same
// information the browser push shows (infra/supabase/functions/_shared/pushPayload.ts).
// Kept as plain data so the wording of the two stays easy to compare.
const copy = {
  ru: {
    task: 'Задача',
    project: 'Проект',
    task_assigned: ['Новая задача', (a, t) => `${a} назначил(а) вам: ${t}`, (t) => `Вам назначена задача: ${t}`],
    comment_mention: ['Упоминание в комментарии', (a, t) => `${a} упомянул(а) вас в «${t}»`, (t) => `Вас упомянули в «${t}»`],
    task_updated: ['Задача изменилась', (a, t) => `${a} изменил(а) задачу: ${t}`, (t) => `Изменена задача: ${t}`],
    reminder: ['Напоминание о задаче', (t) => `Сегодня: ${t}`, (t) => `Завтра: ${t}`, (t, d) => `${t} — начало ${d}`],
    project_milestone_added: ['Новая веха', (a, p, w) => `${a} добавил(а) веху ${w} в проект «${p}»`, (p, w) => `Добавлена новая веха ${w} в проект «${p}»`],
    project_milestone_moved: ['Веха перенесена', (a, p, t, d) => `${a} перенёс(ла) веху «${t}» на ${d} в проекте «${p}»`, (p, t, d) => `Веха «${t}» перенесена на ${d} в проекте «${p}»`],
    project_note_added: ['Новая заметка', (a, p) => `${a} добавил(а) заметку в проекте «${p}»`, (p) => `Добавлена новая заметка в проекте «${p}»`],
    project_contacts_changed: ['Контакты изменены', (a, p) => `${a} изменил(а) контакты в проекте «${p}»`, (p) => `Изменены контакты в проекте «${p}»`],
  },
  en: {
    task: 'Task',
    project: 'Project',
    task_assigned: ['New task', (a, t) => `${a} assigned you: ${t}`, (t) => `You were assigned: ${t}`],
    comment_mention: ['Mentioned in a comment', (a, t) => `${a} mentioned you in "${t}"`, (t) => `You were mentioned in "${t}"`],
    task_updated: ['Task updated', (a, t) => `${a} updated: ${t}`, (t) => `Updated: ${t}`],
    reminder: ['Task reminder', (t) => `Today: ${t}`, (t) => `Tomorrow: ${t}`, (t, d) => `${t} — starts ${d}`],
    project_milestone_added: ['New milestone', (a, p, w) => `${a} added a milestone to "${p}": ${w}`, (p, w) => `New milestone in "${p}": ${w}`],
    project_milestone_moved: ['Milestone moved', (a, p, t, d) => `${a} moved the milestone "${t}" in "${p}" to ${d}`, (p, t, d) => `The milestone "${t}" in "${p}" moved to ${d}`],
    project_note_added: ['New note', (a, p) => `${a} added a note to "${p}"`, (p) => `New note in "${p}"`],
    project_contacts_changed: ['Contacts updated', (a, p) => `${a} updated the contacts of "${p}"`, (p) => `The contacts of "${p}" were updated`],
  },
  de: {
    task: 'Aufgabe',
    project: 'Projekt',
    task_assigned: ['Neue Aufgabe', (a, t) => `${a} hat Ihnen zugewiesen: ${t}`, (t) => `Ihnen wurde zugewiesen: ${t}`],
    comment_mention: ['In einem Kommentar erwähnt', (a, t) => `${a} hat Sie in „${t}“ erwähnt`, (t) => `Sie wurden in „${t}“ erwähnt`],
    task_updated: ['Aufgabe geändert', (a, t) => `${a} hat geändert: ${t}`, (t) => `Geändert: ${t}`],
    reminder: ['Erinnerung an eine Aufgabe', (t) => `Heute: ${t}`, (t) => `Morgen: ${t}`, (t, d) => `${t} – Beginn am ${d}`],
    project_milestone_added: ['Neuer Meilenstein', (a, p, w) => `${a} hat einen Meilenstein zu „${p}“ hinzugefügt: ${w}`, (p, w) => `Neuer Meilenstein in „${p}“: ${w}`],
    project_milestone_moved: ['Meilenstein verschoben', (a, p, t, d) => `${a} hat den Meilenstein „${t}“ in „${p}“ auf den ${d} verschoben`, (p, t, d) => `Der Meilenstein „${t}“ in „${p}“ wurde auf den ${d} verschoben`],
    project_note_added: ['Neue Notiz', (a, p) => `${a} hat eine Notiz zu „${p}“ hinzugefügt`, (p) => `Neue Notiz in „${p}“`],
    project_contacts_changed: ['Kontakte geändert', (a, p) => `${a} hat die Kontakte von „${p}“ geändert`, (p) => `Die Kontakte von „${p}“ wurden geändert`],
  },
};
const dateLocales = { ru: 'ru-RU', en: 'en-US', de: 'de-DE' };
const projectKinds = ['project_milestone_added', 'project_milestone_moved', 'project_note_added', 'project_contacts_changed'];
const taskKinds = ['task_assigned', 'comment_mention', 'task_updated', 'task_reminder'];

// APNs caps the whole payload at 4 KB; a title or a comment can be longer.
const clip = (value, max) => {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

// pg returns a `date` column as a Date at local midnight; tests pass a string.
function dayAndMonth(language, value) {
  let date;
  if (value instanceof Date) {
    date = new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  } else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(dateLocales[language], { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
}

/** `{ title, body }` for a claimed row, or null for a kind this service does not send. */
function alertFor(row) {
  if (!taskKinds.includes(row.kind) && !projectKinds.includes(row.kind)) return null;
  const language = Object.hasOwn(copy, row.language) ? row.language : 'en';
  const text = copy[language];
  const actor = clip(row.actor_name, 60);

  if (projectKinds.includes(row.kind)) {
    const [title, withActor, plain] = text[row.kind];
    const project = clip(row.project_name, 80) || text.project;
    if (row.kind === 'project_milestone_moved') {
      const milestone = clip(row.title, 120);
      const date = dayAndMonth(language, row.start_date);
      return { title, body: actor ? withActor(actor, project, milestone, date) : plain(project, milestone, date) };
    }
    const what = [dayAndMonth(language, row.start_date), clip(row.title, 120)].filter(Boolean).join(' — ');
    return { title, body: actor ? withActor(actor, project, what) : plain(project, what) };
  }

  const task = clip(row.title, 120) || text.task;
  if (row.kind === 'task_reminder') {
    const [title, today, tomorrow, onDate] = text.reminder;
    const date = dayAndMonth(language, row.start_date);
    if (row.reminder_days_before === 0) return { title, body: today(task) };
    if (row.reminder_days_before === 1) return { title, body: tomorrow(task) };
    return { title, body: date ? onDate(task, date) : task };
  }

  const [title, withActor, plain] = text[row.kind];
  const preview = row.kind === 'comment_mention' ? clip(row.preview, 180) : '';
  if (preview) return { title: `${title} · ${task}`.slice(0, 160), body: actor ? `${actor}: ${preview}` : preview };
  return { title, body: actor ? withActor(actor, task) : plain(task) };
}

module.exports = { alertFor, projectKinds };

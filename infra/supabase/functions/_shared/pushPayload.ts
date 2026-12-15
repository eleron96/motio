// Render the JSON payload the service worker turns into a browser notification.
// Text is localized by the recipient's profile locale (ru/en/de), mirroring the
// email render helpers (welcomeEmail.ts / broadcastEmail.ts).
export type PushLocale = "ru" | "en" | "de";

/** The push language for a profile locale; anything unknown gets English. */
export const toPushLocale = (locale: unknown): PushLocale =>
  locale === "ru" || locale === "de" ? locale : "en";

interface PushCopy {
  testTitle: string;
  testBody: string;
  task: string;
  someone: string;
  assignedHeading: string;
  assignedBy: (actor: string, title: string) => string;
  assigned: (title: string) => string;
  mentionHeading: string;
  mentionedIn: (actor: string, title: string) => string;
  updatedHeading: string;
  updatedBy: (actor: string, title: string) => string;
  updated: (title: string) => string;
  reminderHeading: string;
  reminderToday: (title: string) => string;
  reminderTomorrow: (title: string) => string;
  reminderOn: (title: string, date: string) => string;
  project: string;
  milestoneHeading: string;
  /** `what` is "17 December — Handover": the date and the title, whichever exist. */
  milestoneAddedBy: (actor: string, what: string, project: string) => string;
  milestoneAdded: (what: string, project: string) => string;
  milestoneMovedHeading: string;
  milestoneMovedBy: (actor: string, title: string, date: string, project: string) => string;
  milestoneMoved: (title: string, date: string, project: string) => string;
  noteHeading: string;
  noteAddedBy: (actor: string, project: string) => string;
  noteAdded: (project: string) => string;
  contactsHeading: string;
  contactsChangedBy: (actor: string, project: string) => string;
  contactsChanged: (project: string) => string;
}

const COPY: Record<PushLocale, PushCopy> = {
  ru: {
    testTitle: "Motio — проверка уведомлений",
    testBody: "Пуш-уведомления работают. Так будут приходить оповещения о задачах.",
    task: "Задача",
    someone: "Кто-то",
    assignedHeading: "Новая задача",
    assignedBy: (actor, title) => `${actor} назначил(а) вам: ${title}`,
    assigned: (title) => `Вам назначена задача: ${title}`,
    mentionHeading: "Упоминание в комментарии",
    mentionedIn: (actor, title) => `${actor} упомянул(а) вас в «${title}»`,
    updatedHeading: "Задача изменилась",
    updatedBy: (actor, title) => `${actor} изменил(а) задачу: ${title}`,
    updated: (title) => `Изменена задача: ${title}`,
    reminderHeading: "Напоминание о задаче",
    reminderToday: (title) => `Сегодня: ${title}`,
    reminderTomorrow: (title) => `Завтра: ${title}`,
    reminderOn: (title, date) => `${title} — начало ${date}`,
    project: "Проект",
    milestoneHeading: "Новая веха",
    milestoneAddedBy: (actor, what, project) => `${actor} добавил(а) веху ${what} в проект «${project}»`,
    milestoneAdded: (what, project) => `Добавлена новая веха ${what} в проект «${project}»`,
    milestoneMovedHeading: "Веха перенесена",
    milestoneMovedBy: (actor, title, date, project) => `${actor} перенёс(ла) веху «${title}» на ${date} в проекте «${project}»`,
    milestoneMoved: (title, date, project) => `Веха «${title}» перенесена на ${date} в проекте «${project}»`,
    noteHeading: "Новая заметка",
    noteAddedBy: (actor, project) => `${actor} добавил(а) заметку в проекте «${project}»`,
    noteAdded: (project) => `Добавлена новая заметка в проекте «${project}»`,
    contactsHeading: "Контакты изменены",
    contactsChangedBy: (actor, project) => `${actor} изменил(а) контакты в проекте «${project}»`,
    contactsChanged: (project) => `Изменены контакты в проекте «${project}»`,
  },
  en: {
    testTitle: "Motio — test notification",
    testBody: "Push notifications are working. This is how task alerts will arrive.",
    task: "Task",
    someone: "Someone",
    assignedHeading: "New task",
    assignedBy: (actor, title) => `${actor} assigned you: ${title}`,
    assigned: (title) => `You were assigned: ${title}`,
    mentionHeading: "Mentioned in a comment",
    mentionedIn: (actor, title) => `${actor} mentioned you in "${title}"`,
    updatedHeading: "Task updated",
    updatedBy: (actor, title) => `${actor} updated: ${title}`,
    updated: (title) => `Updated: ${title}`,
    reminderHeading: "Task reminder",
    reminderToday: (title) => `Today: ${title}`,
    reminderTomorrow: (title) => `Tomorrow: ${title}`,
    reminderOn: (title, date) => `${title} — starts ${date}`,
    project: "Project",
    milestoneHeading: "New milestone",
    milestoneAddedBy: (actor, what, project) => `${actor} added a milestone to "${project}": ${what}`,
    milestoneAdded: (what, project) => `New milestone in "${project}": ${what}`,
    milestoneMovedHeading: "Milestone moved",
    milestoneMovedBy: (actor, title, date, project) => `${actor} moved the milestone "${title}" in "${project}" to ${date}`,
    milestoneMoved: (title, date, project) => `The milestone "${title}" in "${project}" moved to ${date}`,
    noteHeading: "New note",
    noteAddedBy: (actor, project) => `${actor} added a note to "${project}"`,
    noteAdded: (project) => `New note in "${project}"`,
    contactsHeading: "Contacts updated",
    contactsChangedBy: (actor, project) => `${actor} updated the contacts of "${project}"`,
    contactsChanged: (project) => `The contacts of "${project}" were updated`,
  },
  de: {
    testTitle: "Motio – Testbenachrichtigung",
    testBody: "Push-Benachrichtigungen funktionieren. So kommen Hinweise zu Aufgaben bei Ihnen an.",
    task: "Aufgabe",
    someone: "Jemand",
    assignedHeading: "Neue Aufgabe",
    assignedBy: (actor, title) => `${actor} hat Ihnen zugewiesen: ${title}`,
    assigned: (title) => `Ihnen wurde zugewiesen: ${title}`,
    mentionHeading: "In einem Kommentar erwähnt",
    mentionedIn: (actor, title) => `${actor} hat Sie in „${title}“ erwähnt`,
    updatedHeading: "Aufgabe geändert",
    updatedBy: (actor, title) => `${actor} hat geändert: ${title}`,
    updated: (title) => `Geändert: ${title}`,
    reminderHeading: "Erinnerung an eine Aufgabe",
    reminderToday: (title) => `Heute: ${title}`,
    reminderTomorrow: (title) => `Morgen: ${title}`,
    reminderOn: (title, date) => `${title} – Beginn am ${date}`,
    project: "Projekt",
    milestoneHeading: "Neuer Meilenstein",
    milestoneAddedBy: (actor, what, project) => `${actor} hat einen Meilenstein zu „${project}“ hinzugefügt: ${what}`,
    milestoneAdded: (what, project) => `Neuer Meilenstein in „${project}“: ${what}`,
    milestoneMovedHeading: "Meilenstein verschoben",
    milestoneMovedBy: (actor, title, date, project) => `${actor} hat den Meilenstein „${title}“ in „${project}“ auf den ${date} verschoben`,
    milestoneMoved: (title, date, project) => `Der Meilenstein „${title}“ in „${project}“ wurde auf den ${date} verschoben`,
    noteHeading: "Neue Notiz",
    noteAddedBy: (actor, project) => `${actor} hat eine Notiz zu „${project}“ hinzugefügt`,
    noteAdded: (project) => `Neue Notiz in „${project}“`,
    contactsHeading: "Kontakte geändert",
    contactsChangedBy: (actor, project) => `${actor} hat die Kontakte von „${project}“ geändert`,
    contactsChanged: (project) => `Die Kontakte von „${project}“ wurden geändert`,
  },
};

export interface PushContent {
  title: string;
  body: string;
  url: string;
  tag?: string;
  /** Recipient's unread count — the SW mirrors it onto the app icon badge. */
  badge?: number;
}

export const renderTestPush = (locale: PushLocale, appUrl: string): PushContent => {
  const copy = COPY[locale];
  return {
    title: copy.testTitle,
    body: copy.testBody,
    url: appUrl || "/",
    tag: "motio-test",
  };
};

export type NotificationPushType =
  | "task_assigned"
  | "comment_mention"
  | "task_updated"
  | "task_reminder"
  | "project_milestone_added"
  | "project_milestone_moved"
  | "project_note_added"
  | "project_contacts_changed";

export interface NotificationPushInput {
  type: NotificationPushType;
  actorName: string | null;
  taskTitle: string;
  commentPreview: string | null;
  /** Reminders only: the task's first day (YYYY-MM-DD) and how far ahead it was when the reminder fired. */
  taskStartDate?: string | null;
  reminderDaysBefore?: number | null;
  /** Project notices only. The milestone's title and date travel in taskTitle / taskStartDate. */
  projectName?: string | null;
}

const DATE_LOCALES: Record<PushLocale, string> = { ru: "ru-RU", en: "en-US", de: "de-DE" };

/** "25 ноября" / "November 25" / "25. November" for a YYYY-MM-DD date; empty when it is not a date. */
export const formatPushDate = (locale: PushLocale, isoDate: string | null | undefined): string => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "";
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(DATE_LOCALES[locale], {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
};

export interface PushLink {
  taskId: string | null;
  workspaceId: string | null;
  projectId?: string | null;
}

// Deep link the notification click opens: straight to the task on the timeline
// (/app?ws=..&task=..), with panel=1 when the comments should be visible.
// Falls back to the app root when the notification has no task reference.
export const buildPushUrl = (
  appUrl: string,
  link: PushLink,
  openPanel: boolean,
): string => {
  const base = (appUrl || "").replace(/\/+$/, "");
  if (!link.taskId || !link.workspaceId) return base || "/";
  const params = new URLSearchParams({ ws: link.workspaceId, task: link.taskId });
  if (openPanel) params.set("panel", "1");
  return `${base}/app?${params.toString()}`;
};

// Deep link of a project notice: the project card (/app/projects?ws=..&project=..).
export const buildProjectPushUrl = (appUrl: string, link: PushLink): string => {
  const base = (appUrl || "").replace(/\/+$/, "");
  if (!link.projectId || !link.workspaceId) return base || "/";
  const params = new URLSearchParams({ ws: link.workspaceId, project: link.projectId });
  return `${base}/app/projects?${params.toString()}`;
};

// Turn a user_notifications row into the notification the browser shows. Text is
// localized by the recipient's profile locale; `tag` groups by task so a burst
// of edits to the same task collapses instead of stacking.
export const renderNotificationPush = (
  locale: PushLocale,
  input: NotificationPushInput,
  link: PushLink,
  appUrl: string,
): PushContent => {
  const copy = COPY[locale];
  const actor = (input.actorName ?? "").trim();
  const title = input.taskTitle || copy.task;
  let heading: string;
  let body: string;

  switch (input.type) {
    case "task_assigned":
      heading = copy.assignedHeading;
      body = actor ? copy.assignedBy(actor, title) : copy.assigned(title);
      break;
    case "comment_mention":
      heading = copy.mentionHeading;
      body = input.commentPreview
        ? (actor ? `${actor}: ${input.commentPreview}` : input.commentPreview)
        : copy.mentionedIn(actor || copy.someone, title);
      break;
    case "task_updated":
      heading = copy.updatedHeading;
      body = actor ? copy.updatedBy(actor, title) : copy.updated(title);
      break;
    case "task_reminder": {
      // The server counts from the recipient's local day at delivery, including
      // reminders that were due just before midnight and arrived after it.
      const date = formatPushDate(locale, input.taskStartDate);
      heading = copy.reminderHeading;
      if (input.reminderDaysBefore === 0) body = copy.reminderToday(title);
      else if (input.reminderDaysBefore === 1) body = copy.reminderTomorrow(title);
      else body = date ? copy.reminderOn(title, date) : title;
      break;
    }
    case "project_milestone_added":
    case "project_milestone_moved":
    case "project_note_added":
    case "project_contacts_changed": {
      const project = (input.projectName ?? "").trim() || copy.project;
      if (input.type === "project_milestone_added") {
        const what = [formatPushDate(locale, input.taskStartDate), input.taskTitle.trim()]
          .filter(Boolean).join(" — ");
        heading = copy.milestoneHeading;
        body = actor ? copy.milestoneAddedBy(actor, what, project) : copy.milestoneAdded(what, project);
      } else if (input.type === "project_milestone_moved") {
        const date = formatPushDate(locale, input.taskStartDate);
        const milestone = input.taskTitle.trim();
        heading = copy.milestoneMovedHeading;
        body = actor
          ? copy.milestoneMovedBy(actor, milestone, date, project)
          : copy.milestoneMoved(milestone, date, project);
      } else if (input.type === "project_note_added") {
        heading = copy.noteHeading;
        body = actor ? copy.noteAddedBy(actor, project) : copy.noteAdded(project);
      } else {
        heading = copy.contactsHeading;
        body = actor ? copy.contactsChangedBy(actor, project) : copy.contactsChanged(project);
      }
      return {
        title: heading,
        body,
        url: buildProjectPushUrl(appUrl, link),
        tag: link.projectId ? `motio-project-${link.projectId}-${input.type}` : undefined,
      };
    }
  }

  return {
    title: heading,
    body,
    // Mentions open the task with its comments in view; the rest just focus the
    // task on the timeline (mirrors the in-app bell behaviour).
    url: buildPushUrl(appUrl, link, input.type === "comment_mention"),
    tag: link.taskId ? `motio-task-${link.taskId}` : undefined,
  };
};

// Every task projection carries the complete reminder.
const TASK_COLUMNS = [
  'id',
  'title',
  'project_id',
  'assignee_id',
  'assignee_ids',
  'start_date',
  'end_date',
  'status_id',
  'type_id',
  'priority',
  'tag_ids',
  'repeat_id',
  'reminder_days_before',
  'reminder_time_minutes',
  'reminder_time_zone',
];

// The timeline and board share a cache. Descriptions load on open or live update.
export const TASK_CACHE_COLUMNS = [
  ...TASK_COLUMNS,
  'workspace_id',
  'repeat_ends',
  'created_at',
  'updated_at',
].join(',');

export const TASK_LIVE_COLUMNS = `${TASK_CACHE_COLUMNS},description`;
export const TASK_LIST_COLUMNS = [...TASK_COLUMNS, 'description'].join(',');

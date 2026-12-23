-- Task search: what is near today comes first.
--
-- The answer is capped at 200 tasks, and the cap used to keep the oldest ones: a
-- daily series over a year took every place, and a single task further ahead with
-- the same word was not found at all. Now the cap keeps, in this order:
--   1. one occurrence of every series (the one nearest to today) and every
--      single task, nearest first;
--   2. the remaining occurrences, nearest first.
-- A task that is running today is at distance zero. Ties go by start_date, id.
--
-- Parameters, columns, matching, SECURITY INVOKER, grants and the limit are as
-- in 0173. Clients order the results themselves. The /demo sandbox follows the
-- same order: orderTaskSearchHits in src/shared/domain/taskSearch.ts.
--
-- Idempotent. Rollback: re-apply search_workspace_tasks from 0173.

create or replace function public.search_workspace_tasks(
  p_workspace_id uuid,
  p_query text
)
returns table (
  id uuid,
  title text,
  project_id uuid,
  assignee_id uuid,
  assignee_ids uuid[],
  start_date date,
  end_date date,
  status_id uuid,
  type_id uuid,
  priority text,
  tag_ids uuid[],
  repeat_id uuid,
  updated_at timestamptz,
  matched_subtask_title text
)
language sql
stable
security invoker
set search_path = public
as $$
  with search_query as (
    -- Match normalizeSearchQuery: trim/collapse JavaScript whitespace, then
    -- lowercase and fold ё into е. Titles themselves retain their spacing.
    select replace(lower(btrim(regexp_replace(
      coalesce(p_query, ''),
      U&'[\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+',
      ' ', 'g'
    ))), 'ё', 'е') as needle
  ),
  found as (
    select
      t.id, t.title, t.project_id, t.assignee_id, t.assignee_ids,
      t.start_date, t.end_date, t.status_id, t.type_id, t.priority,
      t.tag_ids, t.repeat_id, t.updated_at, matched.title as matched_subtask_title,
      greatest(t.start_date - current_date, current_date - t.end_date, 0) as distance
    from public.tasks t
    cross join search_query q
    left join lateral (
      select s.title
      from public.task_subtasks s
      where s.task_id = t.id
        and s.workspace_id = t.workspace_id
        and strpos(replace(lower(s.title), 'ё', 'е'), q.needle) > 0
      order by s.position, s.id
      limit 1
    ) matched on true
    where t.workspace_id = p_workspace_id
      and char_length(q.needle) >= 2
      and (
        strpos(replace(lower(t.title), 'ё', 'е'), q.needle) > 0
        or matched.title is not null
      )
  ),
  ranked as (
    -- A single task is a series of one, so it is always first in its own.
    select f.*, row_number() over (
      partition by coalesce(f.repeat_id, f.id)
      order by f.distance, f.start_date, f.id
    ) as place_in_series
    from found f
  )
  select
    r.id, r.title, r.project_id, r.assignee_id, r.assignee_ids,
    r.start_date, r.end_date, r.status_id, r.type_id, r.priority,
    r.tag_ids, r.repeat_id, r.updated_at, r.matched_subtask_title
  from ranked r
  order by r.place_in_series > 1, r.distance, r.start_date, r.id
  limit 200;
$$;

revoke all on function public.search_workspace_tasks(uuid, text) from public, anon;
grant execute on function public.search_workspace_tasks(uuid, text) to authenticated, service_role;

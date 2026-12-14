-- A task's reminder runs at a local wall-clock time for each recipient.
-- NULL keeps the 09:00 default for existing tasks and older clients.
-- Only reminder_days_before turns a reminder on or off.
alter table public.tasks
  add column if not exists reminder_time_minutes smallint,
  add column if not exists reminder_changed_at timestamptz;

alter table public.tasks
  drop constraint if exists tasks_reminder_time_minutes_check;
alter table public.tasks
  add constraint tasks_reminder_time_minutes_check
  check (reminder_time_minutes between 0 and 1439);

-- The three-hour catch-up window is for reminders that were already
-- scheduled at their due time. Track actual edits to the reminder separately
-- from updated_at so a title edit or a date move does not suppress a delivery.
-- For initial schedules and existing rows the task's created_at is enough.
create or replace function public.set_task_reminder_changed_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' or new.reminder_days_before is null then
    new.reminder_changed_at := null;
  elsif new.reminder_days_before is distinct from old.reminder_days_before
     or coalesce(new.reminder_time_minutes, 540) <> coalesce(old.reminder_time_minutes, 540)
     or new.reminder_time_zone is distinct from old.reminder_time_zone then
    new.reminder_changed_at := now();
  else
    new.reminder_changed_at := old.reminder_changed_at;
  end if;
  return new;
end;
$$;

revoke all on function public.set_task_reminder_changed_at() from public, anon, authenticated;

drop trigger if exists tasks_set_reminder_changed_at on public.tasks;
create trigger tasks_set_reminder_changed_at
  before insert or update of reminder_days_before, reminder_time_minutes, reminder_time_zone, reminder_changed_at
  on public.tasks for each row execute function public.set_task_reminder_changed_at();

-- Build the local timestamp before applying the zone. Adding elapsed minutes
-- to an instant at midnight would shift the hour on daylight-saving days.
create or replace function public.task_reminder_moment(p_day date, p_time_zone text, p_time_minutes integer)
returns timestamptz
language plpgsql
stable
set search_path = pg_catalog, public
as $$
declare
  local_moment timestamp := p_day + make_interval(mins => coalesce(p_time_minutes, 540));
begin
  return local_moment at time zone coalesce(nullif(btrim(p_time_zone), ''), 'UTC');
exception when others then
  return local_moment at time zone 'UTC';
end;
$$;

revoke all on function public.task_reminder_moment(date, text, integer) from public, anon, authenticated;
grant execute on function public.task_reminder_moment(date, text, integer) to service_role;

-- Keep the original two-argument call available.
create or replace function public.task_reminder_moment(p_day date, p_time_zone text)
returns timestamptz
language sql
stable
set search_path = pg_catalog, public
as $$
  select public.task_reminder_moment(p_day, p_time_zone, null);
$$;

revoke all on function public.task_reminder_moment(date, text) from public, anon, authenticated;
grant execute on function public.task_reminder_moment(date, text) to service_role;

create or replace function public.fire_task_reminders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
  utc_today date := (now() at time zone 'UTC')::date;
begin
  insert into public.user_notifications (
    workspace_id,
    recipient_user_id,
    actor_user_id,
    type,
    task_id,
    task_title_snapshot,
    task_start_date_snapshot,
    reminder_days_before
  )
  select distinct on (a.user_id, t.id)
    t.workspace_id,
    a.user_id,
    null::uuid,
    'task_reminder',
    t.id,
    coalesce(nullif(btrim(t.title), ''), 'Untitled task'),
    t.start_date,
    -- If a delayed delivery crossed local midnight, the push must say
    -- "today" instead of "tomorrow" (or use the date for a past start).
    case when now() >= public.task_reminder_moment(
      t.start_date - t.reminder_days_before + 1,
      coalesce(p.time_zone, t.reminder_time_zone),
      0
    ) then nullif(t.reminder_days_before, 0) - 1
    else t.reminder_days_before end
  from public.tasks t
  left join public.statuses s on s.id = t.status_id
  cross join lateral unnest(coalesce(t.assignee_ids, '{}'::uuid[])) as ta(assignee_id)
  join public.assignees a
    on a.id = ta.assignee_id
   and a.workspace_id = t.workspace_id
  join public.profiles p on p.id = a.user_id
  join public.workspace_members m
    on m.workspace_id = t.workspace_id
   and m.user_id = a.user_id
  cross join lateral (
    select public.task_reminder_moment(
      t.start_date - t.reminder_days_before,
      coalesce(p.time_zone, t.reminder_time_zone),
      t.reminder_time_minutes
    ) as fires_at
  ) moment
  where t.reminder_days_before is not null
    -- Includes yesterday's late reminders and tomorrow in zones ahead of UTC.
    and (t.start_date - t.reminder_days_before) between utc_today - 1 and utc_today + 1
    and coalesce(s.is_final, false) = false
    and coalesce(s.is_cancelled, false) = false
    and a.is_active
    and coalesce(p.status, 'ACTIVE') = 'ACTIVE'
    and coalesce(t.reminder_changed_at, t.created_at) <= moment.fires_at
    and now() >= moment.fires_at
    and now() < moment.fires_at + interval '3 hours'
    and not exists (
      select 1
      from public.user_notifications n
      where n.recipient_user_id = a.user_id
        and n.task_id = t.id
        and n.type = 'task_reminder'
        and n.created_at > now() - interval '12 hours'
    );

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.fire_task_reminders() from public, anon, authenticated;
grant execute on function public.fire_task_reminders() to service_role;

comment on function public.fire_task_reminders() is
  'Writes due task reminders at the selected local time of each assignee, N days before the task starts.';

-- The series rebuild RPC from 0107 creates extra occurrences by cloning
-- the anchor. Include the entire reminder, with a fresh creation timestamp.
create or replace function public.rebuild_repeat_series(
  p_workspace_id uuid,
  p_repeat_id uuid,
  p_anchor_id uuid,
  p_updates jsonb,
  p_delete_ids uuid[],
  p_creates jsonb,
  p_ends text
)
returns setof public.tasks
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_anchor public.tasks%rowtype;
begin
  if not public.is_workspace_editor(p_workspace_id) then
    raise exception 'not authorized to edit this workspace' using errcode = '42501';
  end if;

  -- The anchor is the source of cloned columns for newly created occurrences and
  -- must belong to this workspace + series.
  select * into v_anchor
  from public.tasks
  where id = p_anchor_id
    and workspace_id = p_workspace_id
    and repeat_id = p_repeat_id;
  if not found then
    raise exception 'anchor task % not found in series %', p_anchor_id, p_repeat_id
      using errcode = 'P0002';
  end if;

  -- 1) Reposition existing rows (keep their ids and per-row duration).
  update public.tasks t
  set start_date = (u.value->>'start_date')::date,
      end_date   = (u.value->>'end_date')::date
  from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) as u
  where t.id = (u.value->>'id')::uuid
    and t.workspace_id = p_workspace_id
    and t.repeat_id = p_repeat_id;

  -- 2) Delete the tail beyond the new occurrence count.
  if p_delete_ids is not null and array_length(p_delete_ids, 1) is not null then
    delete from public.tasks
    where id = any(p_delete_ids)
      and workspace_id = p_workspace_id
      and repeat_id = p_repeat_id;
  end if;

  -- 3) Insert new occurrences, cloning columns from the anchor.
  insert into public.tasks (
    workspace_id, title, project_id, assignee_id, assignee_ids,
    start_date, end_date, status_id, type_id, priority, tag_ids,
    description, repeat_id, repeat_ends,
    reminder_days_before, reminder_time_zone, reminder_time_minutes
  )
  select
    p_workspace_id, v_anchor.title, v_anchor.project_id, v_anchor.assignee_id, v_anchor.assignee_ids,
    (c.value->>'start_date')::date, (c.value->>'end_date')::date,
    v_anchor.status_id, v_anchor.type_id, v_anchor.priority, v_anchor.tag_ids,
    v_anchor.description, p_repeat_id, p_ends,
    v_anchor.reminder_days_before, v_anchor.reminder_time_zone, v_anchor.reminder_time_minutes
  from jsonb_array_elements(coalesce(p_creates, '[]'::jsonb)) as c;

  -- 4) Align the chosen end mode across the whole series (never/on can't be
  --    inferred from the rows, so every occupied occurrence must carry it).
  update public.tasks
  set repeat_ends = p_ends
  where workspace_id = p_workspace_id
    and repeat_id = p_repeat_id;

  -- Return the authoritative resulting series for the client to reconcile from.
  return query
    select *
    from public.tasks
    where workspace_id = p_workspace_id
      and repeat_id = p_repeat_id
    order by start_date, id;
end;
$$;

revoke all on function public.rebuild_repeat_series(uuid, uuid, uuid, jsonb, uuid[], jsonb, text) from public, anon;
grant execute on function public.rebuild_repeat_series(uuid, uuid, uuid, jsonb, uuid[], jsonb, text) to authenticated;

comment on function public.rebuild_repeat_series(uuid, uuid, uuid, jsonb, uuid[], jsonb, text) is
  'Atomically rebuild a repeat series (update/delete/insert/sweep in one transaction). '
  'Guarded by is_workspace_editor; every statement scoped to (workspace_id, repeat_id).';

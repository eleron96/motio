-- Notifications for followed projects, and richer native iOS alerts.
--
-- A member who follows a project (project_tracking, 0024) now hears about
-- three things other people do in it:
--   * project_milestone_added  — a milestone was added (its date and title
--     travel in task_start_date_snapshot / task_title_snapshot);
--   * project_note_added       — a note was added to the project feed;
--   * project_contacts_changed — the project team or the contacts of the
--     project's client were added, edited or removed.
-- Adding a task to a project deliberately notifies nobody but its assignees.
--
-- Rules shared by all three (notify_project_trackers):
--   * recipients are active members who follow the project, never the actor;
--   * sample (template) projects and milestones are silent;
--   * a contact edit touches several rows — while the recipient has an unread
--     notice about the same project from the same person younger than
--     10 minutes, no second one is written;
--   * a change to a client's contact concerns every project of that client:
--     each recipient gets ONE notice, for the first project they follow.
--
-- The native iOS claim (0194) returned no names or titles, so the alert could
-- only say "A task was assigned to you." It now returns what the browser push
-- already shows: who did it and what it is about. It also serves the project
-- notices, which have no task.
--
-- Idempotent.
--
-- Rollback:
--   drop trigger if exists milestones_notify_project_trackers on public.milestones;
--   drop trigger if exists project_activity_notify_project_trackers on public.project_activity;
--   drop trigger if exists project_members_notify_project_trackers on public.project_members;
--   drop trigger if exists customer_contacts_notify_project_trackers on public.customer_contacts;
--   drop the four notify_project_* functions and notify_project_trackers;
--   re-apply claim_push_notifications and inbox_list from 0190 and
--   register_ios_push / claim_ios_push from 0194;
--   update public.user_notifications set deleted_at = now()
--    where type like 'project\_%' and deleted_at is null;
--   alter table public.user_notifications drop column if exists project_id,
--                                         drop column if exists project_name_snapshot;

-- ───────────────────────────── columns ─────────────────────────────

alter table public.user_notifications
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists project_name_snapshot text;

-- Deleting a project nulls project_id in its notices: without an index that
-- is a scan of the whole table per deleted project.
create index if not exists user_notifications_project_id_idx
  on public.user_notifications (project_id)
  where project_id is not null;

alter table public.user_notifications
  drop constraint if exists user_notifications_type_check;
alter table public.user_notifications
  add constraint user_notifications_type_check
  check (type in (
    'task_assigned', 'comment_mention', 'export_ready', 'export_failed',
    'task_updated', 'deadline_approaching', 'task_reminder',
    'project_milestone_added', 'project_note_added', 'project_contacts_changed'
  ));

-- ───────────────────────────── who hears ─────────────────────────────

create or replace function public.notify_project_trackers(
  p_workspace_id uuid,
  p_project_ids uuid[],
  p_type text,
  p_title text,
  p_date date,
  p_collapse interval
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is not null and not exists (
    select 1 from public.profiles where id = actor_id
  ) then
    actor_id := null;
  end if;

  -- The joins to workspaces and projects matter: this also runs while a
  -- workspace or a project is being deleted (cascades fire the row triggers),
  -- and a notice must not point at a row that is already gone.
  insert into public.user_notifications (
    workspace_id, recipient_user_id, actor_user_id, type,
    task_title_snapshot, task_start_date_snapshot, project_id, project_name_snapshot
  )
  select distinct on (pt.user_id)
    w.id, pt.user_id, actor_id, p_type,
    coalesce(nullif(btrim(p_title), ''), ''), p_date, p.id, p.name
  from public.projects p
  join public.workspaces w on w.id = p.workspace_id
  join public.project_tracking pt
    on pt.project_id = p.id and pt.workspace_id = p.workspace_id
  join public.workspace_members m
    on m.workspace_id = p.workspace_id and m.user_id = pt.user_id
  join public.profiles pr on pr.id = pt.user_id
  where p.id = any(p_project_ids)
    and p.workspace_id = p_workspace_id
    and not p.is_sample
    and coalesce(pr.status, 'ACTIVE') = 'ACTIVE'
    and (actor_id is null or pt.user_id <> actor_id)
    and (p_collapse is null or not exists (
      select 1
      from public.user_notifications n
      where n.recipient_user_id = pt.user_id
        and n.type = p_type
        and n.project_id = any(p_project_ids)
        and n.actor_user_id is not distinct from actor_id
        and n.read_at is null
        and n.deleted_at is null
        and n.created_at > now() - p_collapse
    ))
  order by pt.user_id, p.archived, lower(p.name), p.id;
end;
$$;

revoke all on function public.notify_project_trackers(uuid, uuid[], text, text, date, interval)
  from public, anon, authenticated;

-- ───────────────────────────── triggers ─────────────────────────────

create or replace function public.notify_project_milestone_added()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not new.is_sample then
    perform public.notify_project_trackers(
      new.workspace_id, array[new.project_id], 'project_milestone_added', new.title, new.date, null
    );
  end if;
  return null;
end;
$$;

revoke all on function public.notify_project_milestone_added() from public, anon, authenticated;

drop trigger if exists milestones_notify_project_trackers on public.milestones;
create trigger milestones_notify_project_trackers
  after insert on public.milestones
  for each row execute function public.notify_project_milestone_added();

create or replace function public.notify_project_note_added()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'comment' then
    perform public.notify_project_trackers(
      new.workspace_id, array[new.project_id], 'project_note_added', null, null, null
    );
  end if;
  return null;
end;
$$;

revoke all on function public.notify_project_note_added() from public, anon, authenticated;

drop trigger if exists project_activity_notify_project_trackers on public.project_activity;
create trigger project_activity_notify_project_trackers
  after insert on public.project_activity
  for each row execute function public.notify_project_note_added();

-- The project team. Reordering the list (position) is not news.
create or replace function public.notify_project_team_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.project_members%rowtype;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_op = 'UPDATE'
     and new.assignee_id is not distinct from old.assignee_id
     and new.role is not distinct from old.role
     and new.tag is not distinct from old.tag
     and new.external_name is not distinct from old.external_name
     and new.external_company is not distinct from old.external_company
     and new.external_email is not distinct from old.external_email
     and new.external_phone is not distinct from old.external_phone then
    return null;
  end if;
  perform public.notify_project_trackers(
    r.workspace_id, array[r.project_id], 'project_contacts_changed', null, null, interval '10 minutes'
  );
  return null;
end;
$$;

revoke all on function public.notify_project_team_changed() from public, anon, authenticated;

drop trigger if exists project_members_notify_project_trackers on public.project_members;
create trigger project_members_notify_project_trackers
  after insert or update or delete on public.project_members
  for each row execute function public.notify_project_team_changed();

-- The contacts of a client belong to every project of that client.
create or replace function public.notify_customer_contacts_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.customer_contacts%rowtype;
  project_ids uuid[];
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_op = 'UPDATE'
     and new.customer_id is not distinct from old.customer_id
     and new.name is not distinct from old.name
     and new.role is not distinct from old.role
     and new.email is not distinct from old.email
     and new.phone is not distinct from old.phone
     and new.tag is not distinct from old.tag
     and new.company is not distinct from old.company then
    return null;
  end if;
  if r.customer_id is null then
    return null;
  end if;

  select array_agg(p.id) into project_ids
  from public.projects p
  where p.workspace_id = r.workspace_id
    and p.customer_id = r.customer_id;

  if project_ids is not null then
    perform public.notify_project_trackers(
      r.workspace_id, project_ids, 'project_contacts_changed', null, null, interval '10 minutes'
    );
  end if;
  return null;
end;
$$;

revoke all on function public.notify_customer_contacts_changed() from public, anon, authenticated;

drop trigger if exists customer_contacts_notify_project_trackers on public.customer_contacts;
create trigger customer_contacts_notify_project_trackers
  after insert or update or delete on public.customer_contacts
  for each row execute function public.notify_customer_contacts_changed();

-- ───────────────────────────── browser push ─────────────────────────────

-- The claim also returns the project now; a changed OUT row type needs a drop
-- first (as in 0190).
drop function if exists public.claim_push_notifications(integer);

create function public.claim_push_notifications(p_limit integer)
returns table (
  id uuid,
  recipient_user_id uuid,
  actor_user_id uuid,
  type text,
  workspace_id uuid,
  task_id uuid,
  task_title_snapshot text,
  task_start_date_snapshot date,
  comment_preview text,
  reminder_days_before smallint,
  project_id uuid,
  project_name_snapshot text
)
language sql
security definer
set search_path = public
as $$
  update public.user_notifications n
  set push_sent_at = now()
  where n.id in (
    select en.id
    from public.user_notifications en
    where en.push_sent_at is null
      and en.deleted_at is null
      and en.created_at > now() - interval '1 hour'
      and en.type in (
        'task_assigned', 'comment_mention', 'task_updated', 'task_reminder',
        'project_milestone_added', 'project_note_added', 'project_contacts_changed'
      )
    order by en.created_at
    for update skip locked
    limit greatest(1, least(p_limit, 200))
  )
  returning n.id, n.recipient_user_id, n.actor_user_id, n.type, n.workspace_id, n.task_id,
            n.task_title_snapshot, n.task_start_date_snapshot, n.comment_preview,
            n.reminder_days_before, n.project_id, n.project_name_snapshot;
$$;

revoke all on function public.claim_push_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_push_notifications(integer) to service_role;

-- ───────────────────────────── bell ─────────────────────────────

-- inbox_list as in 0190, with the project notices and their project.
create or replace function public.inbox_list(
  p_limit integer default 60,
  p_pending_invite_limit integer default 80,
  p_sent_limit integer default 120,
  p_include_sent boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_limit integer := greatest(1, least(200, coalesce(p_limit, 60)));
  v_pending_limit integer := greatest(1, least(200, coalesce(p_pending_invite_limit, 80)));
  v_sent_limit integer := greatest(1, least(400, coalesce(p_sent_limit, 120)));
  v_invites jsonb;
  v_notifications jsonb;
  v_sent jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select lower(btrim(coalesce(u.email, ''))) into v_email
  from auth.users u
  where u.id = v_user;

  select coalesce(jsonb_agg(s.item order by s.created_at desc), '[]'::jsonb) into v_invites
  from (
    select i.created_at, jsonb_build_object(
      'token', i.token,
      'workspaceId', i.workspace_id,
      'workspaceName', coalesce(w.name, 'Workspace'),
      'role', i.role,
      'inviterDisplayName', p.display_name,
      'inviterEmail', p.email
    ) as item
    from public.workspace_invites i
    left join public.workspaces w on w.id = i.workspace_id
    left join public.profiles p on p.id = i.invited_by
    where coalesce(v_email, '') <> ''
      and i.email_normalized = v_email
      and i.accepted_at is null
      and i.revoked_at is null
      and i.expires_at > now()
    order by i.created_at desc
    limit v_pending_limit
  ) s;

  with recent as (
    select n.*
    from public.user_notifications n
    where n.recipient_user_id = v_user
      and n.deleted_at is null
    order by n.created_at desc
    limit v_limit
  ),
  visible as (
    select r.*
    from recent r
    where r.workspace_id is null
       or exists (
         select 1 from public.workspace_members m
         where m.workspace_id = r.workspace_id and m.user_id = v_user
       )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id,
      'type', v.type,
      'workspaceId', v.workspace_id,
      'workspaceName', case when v.workspace_id is null then '' else coalesce(w.name, 'Workspace') end,
      'actorUserId', v.actor_user_id,
      'actorDisplayName', ap.display_name,
      'actorEmail', ap.email,
      'taskId', v.task_id,
      'taskTitle', coalesce(t.title, v.task_title_snapshot, 'Untitled task'),
      'taskStartDate', coalesce(t.start_date, v.task_start_date_snapshot),
      'taskExists', t.id is not null,
      'projectId', v.project_id,
      'projectName', coalesce(pj.name, v.project_name_snapshot),
      'projectExists', pj.id is not null,
      'commentId', case when v.type = 'comment_mention' then v.comment_id end,
      'commentPreview', case when v.type in ('comment_mention', 'export_ready', 'export_failed') then v.comment_preview end,
      'createdAt', v.created_at,
      'readAt', v.read_at
    ) order by v.created_at desc, v.id), '[]'::jsonb) into v_notifications
  from visible v
  left join public.workspaces w on w.id = v.workspace_id
  left join public.profiles ap on ap.id = v.actor_user_id
  left join public.tasks t on t.id = v.task_id
  left join public.projects pj on pj.id = v.project_id
  where v.type in (
    'task_assigned', 'comment_mention', 'task_updated', 'task_reminder',
    'export_ready', 'export_failed',
    'project_milestone_added', 'project_note_added', 'project_contacts_changed'
  );

  if coalesce(p_include_sent, false) then
    select coalesce(jsonb_agg(s.item order by s.created_at desc), '[]'::jsonb) into v_sent
    from (
      select i.created_at, jsonb_build_object(
        'token', i.token,
        'workspaceId', i.workspace_id,
        'workspaceName', coalesce(w.name, 'Workspace'),
        'email', i.email,
        'status', case
          when i.accepted_at is not null then 'accepted'
          when i.revoked_at is not null then case i.revoked_reason
            when 'declined' then 'declined'
            when 'expired' then 'expired'
            else 'canceled'
          end
          when i.expires_at <= now() then 'expired'
          else 'pending'
        end,
        'respondedAt', coalesce(
          i.accepted_at,
          i.revoked_at,
          case when i.expires_at <= now() then i.expires_at end
        )
      ) as item
      from public.workspace_invites i
      left join public.workspaces w on w.id = i.workspace_id
      where i.invited_by = v_user
        and i.created_at >= now() - interval '90 days'
      order by i.created_at desc
      limit v_sent_limit
    ) s;
  end if;

  return jsonb_build_object(
    'invites', v_invites,
    'notifications', v_notifications,
    'sentInvites', v_sent,
    'polledAt', now()
  );
end;
$$;

revoke all on function public.inbox_list(integer, integer, integer, boolean) from public, anon;
grant execute on function public.inbox_list(integer, integer, integer, boolean) to authenticated;


-- ───────────────────────────── native iOS ─────────────────────────────

-- register_ios_push as in 0194; a device may also subscribe to the project
-- notices. An app build that does not know them simply never lists them.
create or replace function public.register_ios_push(
  p_installation_id uuid, p_token text, p_environment text, p_kinds text[], p_language text
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  caller uuid := auth.uid();
  tick timestamptz := statement_timestamp();
  device_token text;
  subscriptions text[];
  binding uuid;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_installation_id is null or p_environment is null or p_environment not in ('development', 'production')
     or p_language is null or p_language not in ('en', 'ru', 'de')
     or p_token is null or length(p_token) not between 32 and 512 or length(p_token) % 2 <> 0
     or p_token !~ '^[0-9a-fA-F]+$'
     or p_kinds is null or cardinality(p_kinds) > 16
     or not (p_kinds <@ array[
       'task_assigned','comment_mention','task_updated','task_reminder',
       'project_milestone_added','project_note_added','project_contacts_changed'
     ]) then
    raise exception 'Invalid iOS push registration' using errcode = '22023';
  end if;
  device_token := lower(p_token);
  subscriptions := array(select distinct k from unnest(p_kinds) k order by k);

  -- Concurrent registration can observe two absent rows. Serialize claims
  -- for each identity before checking ownership, including a first sign-in.
  perform pg_advisory_xact_lock(hashtextextended('ios-install:' || p_installation_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('ios-token:' || p_environment || device_token, 0));
  -- A caller knowing just another installation's UUID must not displace it.
  -- A fresh installation with the *same* token, on the other hand, must
  -- supersede the old binding: the provider already routes to the new owner.
  if exists (
    select 1 from public.ios_push_devices d
    where d.installation_id = p_installation_id and d.user_id <> caller
      and (d.environment <> p_environment or d.token <> device_token)
      and d.refreshed_at > tick - interval '30 days'
  ) then return null; end if;
  if not exists (
    select 1 from public.ios_push_workers w
    where w.environment = p_environment and w.last_seen_at > tick - interval '3 minutes'
  ) or not exists (
    select 1 from public.profiles p where p.id = caller and p.status = 'ACTIVE'
  ) then
    -- A previous account may have signed out offline. Retire its stale binding
    -- only if the new account also proves possession of the same device token.
    delete from public.ios_push_devices
    where installation_id = p_installation_id
      and (user_id = caller or (environment = p_environment and token = device_token));
    return null;
  end if;

  update public.ios_push_devices d
  set refreshed_at = tick, language = p_language, kinds = subscriptions,
      registered_at = case when subscriptions <@ d.kinds then d.registered_at else tick end
  where d.installation_id = p_installation_id and d.user_id = caller
    and d.token = device_token and d.environment = p_environment
    and d.refreshed_at > tick - interval '30 days'
  returning d.binding_id into binding;
  if found then return binding; end if;

  delete from public.ios_push_devices
  where installation_id = p_installation_id or (environment = p_environment and token = device_token);
  insert into public.ios_push_devices (
    user_id, installation_id, token, environment, kinds, language, registered_at, refreshed_at
  ) values (
    caller, p_installation_id, device_token, p_environment, subscriptions, p_language, tick, tick
  ) returning binding_id into binding;
  return binding;
end;
$$;
revoke all on function public.register_ios_push(uuid, text, text, text[], text) from public, anon, service_role;
grant execute on function public.register_ios_push(uuid, text, text, text[], text) to authenticated;

-- claim_ios_push as in 0194, plus what the alert text needs: the actor's
-- name, the task title (live, else the snapshot), the comment preview, the
-- reminder offset and the project. Project notices have no task, so the task
-- join became optional: a notice must have a live task OR a live project.
drop function if exists public.claim_ios_push(text[], integer);

create function public.claim_ios_push(p_environments text[], p_limit integer)
returns table (
  notification_id uuid, binding_id uuid, token text, environment text, language text,
  kind text, task_id uuid, workspace_id uuid, attempt integer, badge integer,
  actor_name text, title text, preview text, start_date date,
  reminder_days_before smallint, project_id uuid, project_name text
)
language sql security definer
set search_path = pg_catalog, pg_temp
as $$
  with candidates as materialized (
    select n.id as notification_id, d.binding_id, d.token, d.environment, d.language,
           n.type, t.id as task_id, n.workspace_id, n.recipient_user_id, n.created_at,
           ap.display_name as actor_name,
           coalesce(t.title, n.task_title_snapshot) as title,
           n.comment_preview as preview,
           coalesce(t.start_date, n.task_start_date_snapshot) as start_date,
           n.reminder_days_before, pj.id as project_id,
           coalesce(pj.name, n.project_name_snapshot) as project_name
    from public.ios_push_devices d
    join public.user_notifications n on n.recipient_user_id = d.user_id
    join public.v_active_workspace_members m on m.workspace_id = n.workspace_id and m.user_id = d.user_id
    left join public.tasks t on t.id = n.task_id and t.workspace_id = n.workspace_id
    left join public.projects pj on pj.id = n.project_id and pj.workspace_id = n.workspace_id
    left join public.profiles ap on ap.id = n.actor_user_id
    left join public.ios_push_deliveries l on l.binding_id = d.binding_id and l.notification_id = n.id
    where d.environment = any(p_environments)
      and d.refreshed_at > statement_timestamp() - interval '30 days'
      and n.read_at is null and n.deleted_at is null and n.type = any(d.kinds)
      and (t.id is not null or (n.task_id is null and pj.id is not null))
      and n.created_at > greatest(statement_timestamp() - interval '1 hour', d.registered_at)
      and n.created_at <= statement_timestamp()
      and (l.attempt is null or (l.attempt < 5 and l.next_at <= statement_timestamp()))
    order by n.created_at, n.id, d.binding_id
    limit greatest(0, least(coalesce(p_limit, 0), 200))
    for update of d skip locked
  ), claimed as (
    insert into public.ios_push_deliveries as l
      (binding_id, notification_id, attempt, in_flight, next_at, expires_at)
    select c.binding_id, c.notification_id, 1, true, statement_timestamp() + interval '3 minutes',
           c.created_at + interval '1 hour'
    from candidates c
    on conflict (binding_id, notification_id) do update
      set attempt = l.attempt + 1, in_flight = true, next_at = excluded.next_at
      where l.attempt < 5 and l.next_at <= statement_timestamp()
    returning l.binding_id, l.notification_id, l.attempt
  ), badges as (
    select n.recipient_user_id, count(*)::integer as unread
    from public.user_notifications n
    where n.recipient_user_id in (select c.recipient_user_id from candidates c)
      and n.read_at is null and n.deleted_at is null
      and (n.workspace_id is null or exists (
        select 1 from public.workspace_members m
        where m.workspace_id = n.workspace_id and m.user_id = n.recipient_user_id
      ))
    group by n.recipient_user_id
  )
  select c.notification_id, c.binding_id, c.token, c.environment, c.language,
         c.type, c.task_id, c.workspace_id, l.attempt, b.unread,
         c.actor_name, c.title, c.preview, c.start_date,
         c.reminder_days_before, c.project_id, c.project_name
  from claimed l
  join candidates c using (binding_id, notification_id)
  join badges b on b.recipient_user_id = c.recipient_user_id
  order by c.created_at, c.notification_id, c.binding_id;
$$;
revoke all on function public.claim_ios_push(text[], integer) from public, anon, authenticated;
grant execute on function public.claim_ios_push(text[], integer) to service_role, postgres;

-- A tracked project's milestone moved to another date: one more notice for
-- the people who track the project (see 0195 for the rules they share).
--
--   * project_milestone_moved — the milestone's title and its NEW date travel
--     in task_title_snapshot / task_start_date_snapshot.
--   * Only a change of the date counts. Renaming a milestone stays silent.
--   * Dragging a milestone until it sits right is one piece of news: while the
--     recipient has an unread notice about this milestone from the same person
--     younger than 2 minutes, that notice gets the latest date instead of a
--     second one being written (as 0150 does for tasks).
--
-- A new type has to be known to every list that names the types: the CHECK,
-- the bell, the browser push claim and the iOS registration.
--
-- Idempotent.
--
-- Rollback:
--   drop trigger if exists milestones_notify_project_trackers_moved on public.milestones;
--   drop function if exists public.notify_project_milestone_moved();
--   re-apply claim_push_notifications, inbox_list and register_ios_push from 0195;
--   update public.user_notifications set deleted_at = now()
--    where type = 'project_milestone_moved' and deleted_at is null.

alter table public.user_notifications
  drop constraint if exists user_notifications_type_check;
alter table public.user_notifications
  add constraint user_notifications_type_check
  check (type in (
    'task_assigned', 'comment_mention', 'export_ready', 'export_failed',
    'task_updated', 'deadline_approaching', 'task_reminder',
    'project_milestone_added', 'project_milestone_moved', 'project_note_added',
    'project_contacts_changed'
  ));

-- notify_project_trackers as in 0195; the collapse window now also compares the
-- title, so that moving two different milestones of one project gives two
-- notices. Contact notices carry an empty title and behave as before.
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
        and n.task_title_snapshot = coalesce(nullif(btrim(p_title), ''), '')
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

create or replace function public.notify_project_milestone_moved()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  actor_id uuid := auth.uid();
begin
  if new.is_sample or new.date is not distinct from old.date then
    return null;
  end if;

  -- Still unread and fresh: show where the milestone ended up.
  update public.user_notifications n
  set task_start_date_snapshot = new.date
  where n.type = 'project_milestone_moved'
    and n.project_id = new.project_id
    and n.task_title_snapshot = coalesce(nullif(btrim(new.title), ''), '')
    and n.actor_user_id is not distinct from actor_id
    and n.read_at is null
    and n.deleted_at is null
    and n.created_at > now() - interval '2 minutes';

  perform public.notify_project_trackers(
    new.workspace_id, array[new.project_id], 'project_milestone_moved', new.title, new.date,
    interval '2 minutes'
  );
  return null;
end;
$$;

revoke all on function public.notify_project_milestone_moved() from public, anon, authenticated;

drop trigger if exists milestones_notify_project_trackers_moved on public.milestones;
create trigger milestones_notify_project_trackers_moved
  after update of date on public.milestones
  for each row execute function public.notify_project_milestone_moved();

-- claim_push_notifications, inbox_list and register_ios_push as in 0195, with
-- the new type added.
create or replace function public.claim_push_notifications(p_limit integer)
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
        'project_milestone_added', 'project_milestone_moved', 'project_note_added',
    'project_contacts_changed'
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
    'project_milestone_added', 'project_milestone_moved', 'project_note_added',
    'project_contacts_changed'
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
       'project_milestone_added','project_milestone_moved','project_note_added',
       'project_contacts_changed'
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

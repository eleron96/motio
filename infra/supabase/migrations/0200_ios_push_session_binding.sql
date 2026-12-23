-- iPhone alerts end together with the sign-in they were turned on under.
--
-- A binding (0194) belonged to the person. Now it also remembers the sign-in, so
-- signing out on every device ends the alerts too: register_ios_push takes
-- session_id from the caller's token, claim_ios_push skips a binding whose
-- session is gone from auth.sessions, and the next heartbeat deletes it.
--
-- Installed apps need no update: parameters and results are the same, and the
-- claim is already in every token. A binding without a session_id (registered
-- before this migration) works as it did and gets one the next time the app
-- renews it.
--
-- No foreign key: auth belongs to GoTrue, and a registration must not fail or
-- be blocked because of it. The functions run as their owner and read
-- auth.sessions directly: that is supabase_admin (superuser) where Liquibase
-- runs as it, and postgres, which owns the table, in development and CI.
--
-- Bodies are the latest ones (heartbeat 0194, claim 0195, register 0196) plus
-- the session. Idempotent.
--
-- Rollback: re-apply ios_push_heartbeat from 0194, claim_ios_push from 0195 and
-- register_ios_push from 0196; the column may stay.

alter table public.ios_push_devices
  add column if not exists session_id uuid;

create or replace function public.ios_push_heartbeat(p_environments text[])
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  tick timestamptz := statement_timestamp();
begin
  delete from public.ios_push_workers
  where not coalesce(environment = any(p_environments), false);

  insert into public.ios_push_workers (environment, last_seen_at)
  select distinct env, tick from unnest(p_environments) env
  where env in ('development', 'production')
  on conflict (environment) do update set last_seen_at = tick;

  delete from public.ios_push_devices d
  where d.refreshed_at <= tick - interval '30 days'
     or (d.session_id is not null
         and not exists (select 1 from auth.sessions s where s.id = d.session_id));
  delete from public.ios_push_deliveries where expires_at <= tick;
end;
$$;
revoke all on function public.ios_push_heartbeat(text[]) from public, anon, authenticated;
grant execute on function public.ios_push_heartbeat(text[]) to service_role, postgres;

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
  sign_in uuid;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  -- The sign-in is extra knowledge, not a condition: a token without a usable
  -- session_id registers all the same, and the binding works as before 0200.
  begin
    sign_in := (auth.jwt() ->> 'session_id')::uuid;
  exception when others then
    sign_in := null;
  end;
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
  ) or (sign_in is not null and not exists (
    -- The token outlives a sign-out by up to its lifetime: do not bind again to
    -- a sign-in that is over.
    select 1 from auth.sessions s where s.id = sign_in and s.user_id = caller
  )) then
    -- A previous account may have signed out offline. Retire its stale binding
    -- only if the new account also proves possession of the same device token.
    delete from public.ios_push_devices
    where installation_id = p_installation_id
      and (user_id = caller or (environment = p_environment and token = device_token));
    return null;
  end if;

  update public.ios_push_devices d
  set refreshed_at = tick, language = p_language, kinds = subscriptions, session_id = sign_in,
      registered_at = case when subscriptions <@ d.kinds then d.registered_at else tick end
  where d.installation_id = p_installation_id and d.user_id = caller
    and d.token = device_token and d.environment = p_environment
    and d.refreshed_at > tick - interval '30 days'
  returning d.binding_id into binding;
  if found then return binding; end if;

  delete from public.ios_push_devices
  where installation_id = p_installation_id or (environment = p_environment and token = device_token);
  insert into public.ios_push_devices (
    user_id, installation_id, token, environment, kinds, language, registered_at, refreshed_at, session_id
  ) values (
    caller, p_installation_id, device_token, p_environment, subscriptions, p_language, tick, tick, sign_in
  ) returning binding_id into binding;
  return binding;
end;
$$;
revoke all on function public.register_ios_push(uuid, text, text, text[], text) from public, anon, service_role;
grant execute on function public.register_ios_push(uuid, text, text, text[], text) to authenticated;

create or replace function public.claim_ios_push(p_environments text[], p_limit integer)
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
      and (d.session_id is null
           or exists (select 1 from auth.sessions s where s.id = d.session_id))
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

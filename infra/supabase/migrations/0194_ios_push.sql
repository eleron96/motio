-- Native alerts consume unread inbox events independently of the browser's
-- push_sent_at. No new notification trigger or changes to the Web Push queue.
-- A service without Apple credentials advertises no supported environments.
create table if not exists public.ios_push_workers (
  environment text primary key check (environment in ('development', 'production')),
  last_seen_at timestamptz not null
);

create table if not exists public.ios_push_devices (
  binding_id uuid primary key default gen_random_uuid(),
  installation_id uuid not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  environment text not null check (environment in ('development', 'production')),
  token text not null check (token ~ '^[0-9a-f]+$' and length(token) between 32 and 512 and length(token) % 2 = 0),
  unique (environment, token),
  language text not null check (language in ('ru', 'en', 'de')),
  kinds text[] not null,
  registered_at timestamptz not null,
  refreshed_at timestamptz not null
);
create index if not exists ios_push_devices_user_idx on public.ios_push_devices (user_id);
create index if not exists ios_push_devices_refresh_idx on public.ios_push_devices (refreshed_at);

-- One lease per device and inbox event. next_at is the lease deadline during
-- a send, a retry deadline after a transient failure, and NULL once settled.
-- Keep settled IDs until the source event ages out of the one-hour window.
create table if not exists public.ios_push_deliveries (
  binding_id uuid not null references public.ios_push_devices(binding_id) on delete cascade,
  notification_id uuid not null,
  attempt integer not null check (attempt between 1 and 5),
  in_flight boolean not null,
  next_at timestamptz,
  expires_at timestamptz not null,
  primary key (binding_id, notification_id)
);
create index if not exists ios_push_deliveries_expiry_idx on public.ios_push_deliveries (expires_at);

-- Supabase sets default grants on new public tables. No direct client access,
-- even for the owner of a device. Only the worker can read a device token.
alter table public.ios_push_workers enable row level security;
alter table public.ios_push_devices enable row level security;
alter table public.ios_push_deliveries enable row level security;
revoke all on public.ios_push_workers, public.ios_push_devices, public.ios_push_deliveries
  from public, anon, authenticated;
grant select, insert, update, delete on public.ios_push_workers, public.ios_push_devices, public.ios_push_deliveries
  to service_role;

-- A full list on each tick, including an empty list when disabled. Readiness
-- gates registration only. A recovering worker can still retry existing leases
-- using its configured environments before it announces readiness again.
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

  delete from public.ios_push_devices where refreshed_at <= tick - interval '30 days';
  delete from public.ios_push_deliveries where expires_at <= tick;
end;
$$;
revoke all on function public.ios_push_heartbeat(text[]) from public, anon, authenticated;
grant execute on function public.ios_push_heartbeat(text[]) to service_role, postgres;

-- The opaque installation UUID survives a token refresh. Retire both the
-- previous token of this installation and any prior owner of the new token.
-- Each ownership change gets a new binding so late results cannot revoke it.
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
     or p_kinds is null or cardinality(p_kinds) > 4
     or not (p_kinds <@ array['task_assigned','comment_mention','task_updated','task_reminder']) then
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

create or replace function public.unregister_ios_push(p_installation_id uuid)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ios-install:' || p_installation_id::text, 0));
  delete from public.ios_push_devices where user_id = caller and installation_id = p_installation_id;
end;
$$;
revoke all on function public.unregister_ios_push(uuid) from public, anon, service_role;
grant execute on function public.unregister_ios_push(uuid) to authenticated;

-- Recheck access, subscriptions and read state on every claim, even a retry.
-- Row locks cover only our devices; browser claims and inbox edits are free
-- to proceed. The unique pair and conditional update also guard a stale scan.
create or replace function public.claim_ios_push(p_environments text[], p_limit integer)
returns table (
  notification_id uuid, binding_id uuid, token text, environment text, language text,
  kind text, task_id uuid, workspace_id uuid, attempt integer, badge integer
)
language sql security definer
set search_path = pg_catalog, pg_temp
as $$
  with candidates as materialized (
    select n.id as notification_id, d.binding_id, d.token, d.environment, d.language,
           n.type, n.task_id, n.workspace_id, n.recipient_user_id, n.created_at
    from public.ios_push_devices d
    join public.user_notifications n on n.recipient_user_id = d.user_id
    join public.v_active_workspace_members m on m.workspace_id = n.workspace_id and m.user_id = d.user_id
    join public.tasks t on t.id = n.task_id and t.workspace_id = n.workspace_id
    left join public.ios_push_deliveries l on l.binding_id = d.binding_id and l.notification_id = n.id
    where d.environment = any(p_environments)
      and d.refreshed_at > statement_timestamp() - interval '30 days'
      and n.read_at is null and n.deleted_at is null and n.type = any(d.kinds)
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
         c.type, c.task_id, c.workspace_id, l.attempt, b.unread
  from claimed l
  join candidates c using (binding_id, notification_id)
  join badges b on b.recipient_user_id = c.recipient_user_id
  order by c.created_at, c.notification_id, c.binding_id;
$$;
revoke all on function public.claim_ios_push(text[], integer) from public, anon, authenticated;
grant execute on function public.claim_ios_push(text[], integer) to service_role, postgres;

create or replace function public.finish_ios_push(
  p_notification_id uuid, p_binding_id uuid, p_attempt integer, p_result text
)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  tick timestamptz := statement_timestamp();
begin
  if p_result is null or p_result not in ('sent', 'invalid', 'retry', 'drop') then
    raise exception 'Invalid iOS push outcome' using errcode = '22023';
  end if;
  -- Lock the device before its deliveries, in the same order as rotation.
  if p_result = 'invalid' then
    perform 1 from public.ios_push_devices where binding_id = p_binding_id for update;
  end if;
  update public.ios_push_deliveries
  set in_flight = false,
      next_at = case when p_result = 'retry' and attempt < 5
        then tick + (1 << (attempt - 1)) * interval '1 minute' end
  where binding_id = p_binding_id and notification_id = p_notification_id
    and attempt = p_attempt and in_flight and next_at > tick;
  if found and p_result = 'invalid' then
    delete from public.ios_push_devices where binding_id = p_binding_id;
  end if;
end;
$$;
revoke all on function public.finish_ios_push(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.finish_ios_push(uuid, uuid, integer, text) to service_role, postgres;

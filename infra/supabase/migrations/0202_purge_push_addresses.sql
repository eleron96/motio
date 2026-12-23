-- Notification addresses go away with the account.
--
-- push_subscriptions (0120) and ios_push_devices (0194) reference public.profiles
-- with ON DELETE CASCADE, but a purge anonymises the profile row and keeps it, so
-- the cascade never fired and the addresses of the person's browsers and phones
-- stayed. The same was true of the usage days before 0197.
--
-- Fix: _finalize_profile_purge deletes them itself, and rows of accounts that are
-- already purged go now. ios_push_deliveries follow their device by cascade.
--
-- Unchanged: everything else a purge does (0197), including the kept
-- display_name.
--
-- Idempotent. Rollback: re-apply _finalize_profile_purge from 0197.

create or replace function public._finalize_profile_purge(
  target_user_id uuid,
  email_hash text,
  metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  synthetic_email text;
  current_status account_status;
begin
  if target_user_id is null then
    raise exception 'account_purge_missing_user_id';
  end if;

  select status into current_status
  from public.profiles
  where id = target_user_id;

  if current_status is null then
    raise exception 'account_purge_profile_not_found'
      using hint = 'Profile row is missing for target_user_id';
  end if;

  if current_status <> 'PENDING_DELETION' then
    raise exception 'account_purge_invalid_state'
      using hint = format('Profile is in %s, expected PENDING_DELETION', current_status);
  end if;

  synthetic_email := 'deleted-' || target_user_id::text || '@motio.invalid';

  update auth.users
     set email = synthetic_email,
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
           || jsonb_build_object('purged_at', now()),
         email_confirmed_at = null,
         phone = null,
         phone_confirmed_at = null,
         banned_until = now() + interval '100 years'
   where id = target_user_id;

  update public.profiles
     set status = 'PURGED',
         status_changed_at = now(),
         purge_after = null,
         email = synthetic_email,
         avatar_url = null,
         preferences = '{}'::jsonb
   where id = target_user_id;

  delete from public.user_usage_days where user_id = target_user_id;
  delete from public.push_subscriptions where user_id = target_user_id;
  delete from public.ios_push_devices where user_id = target_user_id;

  insert into public.account_deletion_events (user_id, email_hash, event_type, metadata)
  values (target_user_id, email_hash, 'purged', coalesce(metadata, '{}'::jsonb));

  return jsonb_build_object(
    'user_id', target_user_id,
    'status', 'PURGED',
    'synthetic_email', synthetic_email
  );
end;
$$;

delete from public.push_subscriptions s
 using public.profiles p
 where p.id = s.user_id
   and p.status = 'PURGED';

delete from public.ios_push_devices d
 using public.profiles p
 where p.id = d.user_id
   and p.status = 'PURGED';

revoke all on function public._finalize_profile_purge(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public._finalize_profile_purge(uuid, text, jsonb) to service_role;

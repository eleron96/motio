-- The daily usage snapshot (0154) was meant to go away with the account: its rows
-- cascade from public.profiles, and the privacy policy says they are deleted
-- together with the account. A purge never deletes the profile row, though, it
-- anonymises it (workspaces keep the person's name next to their tasks and
-- comments), so the cascade never fired and the rows stayed.
--
-- Fix: _finalize_profile_purge deletes them itself, and rows of accounts that
-- are already purged go now.
--
-- Unchanged: everything else a purge anonymises, the kept display_name, the
-- PENDING_DELETION state check, the 'purged' event, the 100-year ban (0151).
--
-- Rollback: re-apply the _finalize_profile_purge definition from 0151.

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

  insert into public.account_deletion_events (user_id, email_hash, event_type, metadata)
  values (target_user_id, email_hash, 'purged', coalesce(metadata, '{}'::jsonb));

  return jsonb_build_object(
    'user_id', target_user_id,
    'status', 'PURGED',
    'synthetic_email', synthetic_email
  );
end;
$$;

delete from public.user_usage_days d
 using public.profiles p
 where p.id = d.user_id
   and p.status = 'PURGED';

revoke all on function public._finalize_profile_purge(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public._finalize_profile_purge(uuid, text, jsonb) to service_role;

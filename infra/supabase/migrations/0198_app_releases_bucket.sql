-- Updates of the Android app: a private bucket that holds the current signed APK
-- and `android/latest.json` (package, versionCode, versionName, sha256). The app
-- reads latest.json with the session of the signed-in user, downloads the APK and
-- hands it to the system installer, which only accepts the same signing key.
--
-- Read: any signed-in user, this bucket only. There is no policy for writing, so
-- files are uploaded with the service key; `anon` sees nothing.
-- An empty bucket means "no updates": nothing changes for a server without the app.
--
-- Rollback: delete the files, then drop the policy and the bucket.

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'storage'
      and table_name = 'buckets'
      and column_name = 'public'
  ) then
    execute $sql$
      insert into storage.buckets (id, name, public)
      values ('app-releases', 'app-releases', false)
      on conflict (id) do nothing
    $sql$;
  else
    insert into storage.buckets (id, name)
    values ('app-releases', 'app-releases')
    on conflict (id) do nothing;
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename  = 'objects'
      and policyname = 'Signed-in users can download app releases'
  ) then
    execute $policy$
      create policy "Signed-in users can download app releases"
        on storage.objects for select
        to authenticated
        using (bucket_id = 'app-releases')
    $policy$;
  end if;
end
$$;

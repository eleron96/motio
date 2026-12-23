-- The text of a mention notification reads like the comment itself.
--
-- The preview was cut from the stored HTML by removing the tags alone, so the
-- character codes stayed in the bell and in the push: "@Anna&nbsp;look at
-- A &amp; B". The editor puts a non-breaking space after every name, so nearly
-- every mention had one. Lines also ran together where a tag was the only thing
-- between them.
--
-- comment_preview_text turns a comment into one line of plain text: a line
-- break or a block becomes a space, other tags go, codes are decoded (&amp;
-- last, so a code the author typed as text survives), spaces collapse, and only
-- then the text is cut to 150 characters.
--
-- Notifications already stored are repaired in place. user_notifications has no
-- triggers and the push queues look at created_at and push_sent_at, which stay
-- as they are, so nothing is sent again. The table is in the Realtime
-- publication: each repaired row is one event for its recipient, and the bell
-- merges a burst of them into one refresh. Deleted notices are left alone.
--
-- Idempotent: the repair must decode a preview once, so it runs only while
-- notify_comment_mention is still the version that stored the codes.
--
-- Rollback: re-apply notify_comment_mention from 0051, then
--   drop function if exists public.comment_preview_text(text);
-- Repaired previews stay as they are.

create or replace function public.comment_preview_text(p_html text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select left(btrim(regexp_replace(
    replace(replace(replace(replace(replace(replace(
      regexp_replace(
        regexp_replace(p_html, '</?(?:br|div|p|li|ul|ol|blockquote|img)\M[^>]*>', ' ', 'gi'),
        '<[a-z/!][^>]*>', '', 'gi'
      ),
      '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&'),
    U&'[\0009-\000D\0020\00A0]+', ' ', 'g'
  )), 150);
$$;

revoke all on function public.comment_preview_text(text) from public, anon, authenticated;
-- The trigger function below may belong to either role that has run migrations.
grant execute on function public.comment_preview_text(text) to postgres;

do $$
begin
  if exists (
    select 1 from pg_proc p
    where p.oid = to_regprocedure('public.notify_comment_mention()')
      and strpos(p.prosrc, 'comment_preview_text') > 0
  ) then
    return;
  end if;

  -- The old cut at 150 could land inside a code: drop that last piece first.
  with repaired as (
    select n.id, public.comment_preview_text(
      case when char_length(n.comment_preview) = 150
        then regexp_replace(n.comment_preview, '&(n|nb|nbs|nbsp|l|lt|g|gt|q|qu|quo|quot|#|#3|#39|a|am|amp)?$', '')
        else n.comment_preview
      end
    ) as preview
    from public.user_notifications n
    where n.type = 'comment_mention'
      and n.deleted_at is null
      and n.comment_preview ~ U&'&|\00A0'
  )
  update public.user_notifications n
  set comment_preview = r.preview
  from repaired r
  where r.id = n.id
    and n.comment_preview is distinct from r.preview;
end;
$$;

-- As in 0051, with the preview built by comment_preview_text.
create or replace function public.notify_comment_mention()
returns trigger as $$
declare
  actor_id    uuid := auth.uid();
  mentioned_id uuid;
  preview      text;
  task_title   text;
begin
  -- Only handle fresh inserts of non-deleted comments with at least one mention
  if tg_op != 'INSERT' then
    return new;
  end if;

  if new.deleted_at is not null then
    return new;
  end if;

  if array_length(new.mentioned_user_ids, 1) is null then
    return new;
  end if;

  preview := public.comment_preview_text(new.content);

  -- Fetch current task title for the snapshot
  select coalesce(t.title, 'Untitled task')
  into task_title
  from public.tasks t
  where t.id = new.task_id;

  -- Iterate over unique mentioned user IDs
  for mentioned_id in
    select distinct unnest(new.mentioned_user_ids)
  loop
    if mentioned_id is null then
      continue;
    end if;

    -- Skip self-mention
    if actor_id is not null and mentioned_id = actor_id then
      continue;
    end if;

    -- Only notify active workspace members
    if not exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = new.workspace_id
        and wm.user_id = mentioned_id
    ) then
      continue;
    end if;

    -- Verify recipient profile exists
    if not exists (
      select 1
      from public.profiles p
      where p.id = mentioned_id
    ) then
      continue;
    end if;

    insert into public.user_notifications (
      workspace_id,
      recipient_user_id,
      actor_user_id,
      type,
      task_id,
      task_title_snapshot,
      comment_id,
      comment_preview
    )
    values (
      new.workspace_id,
      mentioned_id,
      actor_id,
      'comment_mention',
      new.task_id,
      coalesce(task_title, 'Untitled task'),
      new.id,
      preview
    );
  end loop;

  return new;
end;
$$ language plpgsql security definer set search_path = public set row_security = off;

-- Called by the trigger only.
revoke all on function public.notify_comment_mention() from public, anon, authenticated;

-- Crystal People (Lite) · migration 002: AI growth summary + Hindi/Bengali translations
-- Safe to run more than once. Run AFTER schema.sql on an existing database
-- (a fresh setup from the current schema.sql already includes all of this).

-- 1. Cached translations of the manager's comment, e.g. {"hi": "...", "bn": "..."}.
alter table public.reviews
  add column if not exists translations jsonb not null default '{}'::jsonb;

-- 2. Growth-summary cache: translations of the summary, and the newest
--    reviews.updated_at the summary was built from (replaces latest_review_at).
alter table public.ai_summaries
  add column if not exists translations jsonb not null default '{}'::jsonb;
alter table public.ai_summaries
  add column if not exists source_updated_at timestamptz;

alter table public.ai_summaries
  drop column if exists latest_review_at;

-- ai_summaries is a pure cache: rows without the new cache key are simply regenerated.
delete from public.ai_summaries where source_updated_at is null;
alter table public.ai_summaries alter column source_updated_at set not null;

-- 3. updated_at now means "the manager's review content last changed". Saving a
--    translation or an employee acknowledgement must not bump it, or every
--    translation would invalidate the cached growth summary.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.review_month, new.output_quality, new.attendance, new.teamwork, new.comment, new.ai_assisted, new.manager_id)
     is distinct from
     (old.review_month, old.output_quality, old.attendance, old.teamwork, old.comment, old.ai_assisted, old.manager_id)
  then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- 4. Privileges are unchanged (new columns inherit table grants); restated so this
--    file is self-contained.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.people, public.reviews, public.ai_summaries to service_role;
revoke all on public.people, public.reviews, public.ai_summaries from anon, authenticated;

comment on table public.ai_summaries is
  'Cached AI growth summaries (and their translations) per employee. RLS on, no policies: only the server (secret key) can access.';

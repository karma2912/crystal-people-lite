-- Crystal People (Lite): database schema.
-- Run in the Supabase SQL editor. Safe to re-run: every statement is idempotent.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
-- pgcrypto provides crypt()/gen_salt() for hashing seed PINs (bcrypt, $2a$).
-- Supabase keeps extensions in the "extensions" schema.
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- people: managers and employees (one table, distinguished by role)
-- ---------------------------------------------------------------------------
create table if not exists public.people (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  role               text not null check (role in ('manager', 'employee')),
  designation        text,
  department         text,
  manager_id         uuid references public.people (id),
  pin_hash           text not null,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'hi', 'bn')),
  created_at         timestamptz default now()
);

create index if not exists people_manager_id_idx on public.people (manager_id);

-- ---------------------------------------------------------------------------
-- reviews: one monthly check-in per employee per month
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id                uuid primary key default gen_random_uuid(),
  employee_id       uuid not null references public.people (id) on delete cascade,
  manager_id        uuid not null references public.people (id),
  -- Always the first day of the month, e.g. 2026-12-01.
  review_month      date not null check (extract(day from review_month) = 1),
  output_quality    smallint not null check (output_quality between 1 and 5),
  attendance        smallint not null check (attendance between 1 and 5),
  teamwork          smallint not null check (teamwork between 1 and 5),
  overall           numeric(3, 2) generated always as ((output_quality + attendance + teamwork) / 3.0) stored,
  comment           text not null check (length(trim(comment)) >= 10),
  ai_assisted       boolean not null default false,
  employee_ack_at   timestamptz,
  employee_response text check (length(employee_response) <= 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- One review per employee per month, enforced by the database.
  constraint reviews_employee_month_key unique (employee_id, review_month)
);

create index if not exists reviews_employee_month_idx on public.reviews (employee_id, review_month desc);
create index if not exists reviews_month_idx on public.reviews (review_month);

-- Keep updated_at current on every update.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists reviews_set_updated_at on public.reviews;
create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- ai_summaries: cached Gemini coaching summary per employee
-- ---------------------------------------------------------------------------
create table if not exists public.ai_summaries (
  employee_id      uuid primary key references public.people (id) on delete cascade,
  summary          jsonb not null,
  -- Number of reviews and newest review timestamp the summary was built from;
  -- if either changes, the cached summary is stale and gets regenerated.
  review_count     int not null,
  latest_review_at timestamptz not null,
  generated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- RLS is enabled on every table with NO policies, on purpose.
-- The app only talks to Supabase from the server (server components, server
-- actions, route handlers) using the secret key (sb_secret_...), which bypasses
-- RLS. Access control (manager vs. employee, "employees see only their own
-- data") is enforced in the server code from the signed session.
-- With RLS on and no policies, the public publishable/anon key can read or
-- write nothing, even if it leaks or someone calls the Data API directly.
alter table public.people       enable row level security;
alter table public.reviews      enable row level security;
alter table public.ai_summaries enable row level security;

-- ---------------------------------------------------------------------------
-- Privileges for the Data API roles
-- ---------------------------------------------------------------------------
-- Newer Supabase projects no longer grant table access to the API roles
-- automatically. The secret key (sb_secret_...) runs as service_role, so grant
-- it exactly what the app needs. The public anon/publishable key's roles get
-- nothing at all (RLS would block them anyway; this is a second lock).
grant usage on schema public to service_role;
grant select, insert, update, delete on public.people, public.reviews, public.ai_summaries to service_role;
revoke all on public.people, public.reviews, public.ai_summaries from anon, authenticated;

comment on table public.people is
  'Managers and employees. RLS on, no policies: only the server (secret key) can access.';
comment on table public.reviews is
  'Monthly reviews, unique per (employee_id, review_month). RLS on, no policies: only the server (secret key) can access.';
comment on table public.ai_summaries is
  'Cached AI coaching summaries per employee. RLS on, no policies: only the server (secret key) can access.';

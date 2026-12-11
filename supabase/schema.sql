-- Radhika Birthday Guestbook — Supabase Schema, RLS, Validation & Realtime
-- Run this complete script in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  message text not null,
  approved boolean not null default true,
  created_at timestamptz not null default now(),

  constraint wishes_name_length check (char_length(btrim(name)) between 2 and 48),
  constraint wishes_message_length check (char_length(btrim(message)) between 4 and 280)
);

create index if not exists wishes_approved_created_at_idx
  on public.wishes (created_at desc)
  where approved = true;

-- Sanitize whitespace and enforce server-controlled defaults + basic duplicate spam guard
create or replace function public.sanitize_wish_insert()
returns trigger
language plpgsql
as $$
declare
  recent_duplicate_count integer;
begin
  new.name := regexp_replace(btrim(new.name), '\s+', ' ', 'g');
  new.message := regexp_replace(btrim(new.message), '[\r\n\t]+', ' ', 'g');
  new.approved := true;
  new.created_at := now();

  if char_length(new.name) < 2 or char_length(new.name) > 48 then
    raise exception 'Name must be between 2 and 48 characters.';
  end if;

  if char_length(new.message) < 4 or char_length(new.message) > 280 then
    raise exception 'Wish must be between 4 and 280 characters.';
  end if;

  select count(*) into recent_duplicate_count
  from public.wishes
  where lower(name) = lower(new.name)
    and lower(message) = lower(new.message)
    and created_at > now() - interval '5 minutes';

  if recent_duplicate_count > 0 then
    raise exception 'This wish was already received moments ago.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sanitize_wish_insert on public.wishes;
create trigger trg_sanitize_wish_insert
  before insert on public.wishes
  for each row
  execute function public.sanitize_wish_insert();

-- Enable Row Level Security (RLS)
alter table public.wishes enable row level security;

-- Public visitors can read only approved wishes
drop policy if exists "Public can read approved wishes" on public.wishes;
create policy "Public can read approved wishes"
  on public.wishes
  for select
  to anon, authenticated
  using (approved = true);

-- Public visitors can insert new wishes (never update or delete)
drop policy if exists "Public can submit wishes" on public.wishes;
create policy "Public can submit wishes"
  on public.wishes
  for insert
  to anon, authenticated
  with check (
    approved = true
    and char_length(btrim(name)) between 2 and 48
    and char_length(btrim(message)) between 4 and 280
  );

-- Note: No UPDATE or DELETE policies exist for anon/authenticated,
-- so visitors can never edit or remove anyone else's wishes.

-- Enable Supabase Realtime on public.wishes safely
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'wishes'
  ) then
    alter publication supabase_realtime add table public.wishes;
  end if;
end
$$;

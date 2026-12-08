-- Ascension Hub database setup.
-- Paste this whole file into Supabase: SQL Editor > New query > Run.
-- Safe to run more than once.

-- Shared pattern on every table:
--   user_id    : whose row it is (filled in automatically from your login)
--   updated_at : set by the app at the moment you made the edit; the newest edit wins when syncing
--   deleted    : "soft delete" so Undo works and deletes reach your other device

-- Workouts (including rest days). Keeps the old ids from the hub export.
create table if not exists public.sessions (
  id           text primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  date         date not null,
  day          text not null,            -- push, pull, legs, rest, upper, lower, shoulders, backbis, core, athletic, log
  day_label    text,
  slot         int,                      -- position in the rotation (0-6); null for pre-program logs
  note         text,
  source       text,                     -- tracker, hub, pre-program, pwa
  lifts        jsonb not null default '{}'::jsonb,  -- {liftId: {name, sets:[{w,r}], target, hit, next}}
  completed_at timestamptz not null,
  updated_at   timestamptz not null default now(),
  deleted      boolean not null default false
);

-- Next target weight per lift.
create table if not exists public.targets (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  lift_id    text not null,
  weight     numeric not null,
  updated_at timestamptz not null default now(),
  deleted    boolean not null default false,
  primary key (user_id, lift_id)
);

-- Chosen swap per program slot (sticks until you change it).
create table if not exists public.swaps (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  slot_id    text not null,              -- the program lift it replaces, e.g. laterals
  swap_to    text not null,              -- e.g. cable-laterals
  updated_at timestamptz not null default now(),
  deleted    boolean not null default false,
  primary key (user_id, slot_id)
);

-- Mobility done for the night.
create table if not exists public.mobility (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  routine    text not null,
  done_at    timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted    boolean not null default false,
  primary key (user_id, date)
);

-- Morning weight (kept so the two weigh-ins in the export aren't lost).
create table if not exists public.weights (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  lb         numeric(5,1) not null,
  logged_at  timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted    boolean not null default false,
  primary key (user_id, date)
);

-- Small settings and the in-progress workout (key: draft, rest_seconds, sound).
create table if not exists public.app_state (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  key        text not null,
  value      jsonb,
  updated_at timestamptz not null default now(),
  deleted    boolean not null default false,
  primary key (user_id, key)
);

-- synced_at: stamped by the database (not the phone) on every write.
-- Devices ask "what changed since synced_at X?", which works even if the
-- iPhone's and Mac's clocks disagree.
create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$ begin new.synced_at := clock_timestamp(); return new; end $$;

-- Row-level security: you can only ever see and change your own rows.
do $$
declare t text;
begin
  foreach t in array array['sessions','targets','swaps','mobility','weights','app_state'] loop
    execute format('alter table public.%I add column if not exists synced_at timestamptz not null default now()', t);
    execute format('create index if not exists %I on public.%I (user_id, synced_at)', t || '_synced', t);
    execute format('drop trigger if exists touch_synced_at on public.%I', t);
    execute format('create trigger touch_synced_at before insert or update on public.%I
                    for each row execute function public.touch_synced_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Private bucket for clips and stills. Only signed-in users can read it,
-- and once sign-ups are turned off, that is only you.
insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;

drop policy if exists "media read when signed in" on storage.objects;
create policy "media read when signed in" on storage.objects
  for select to authenticated using (bucket_id = 'media');

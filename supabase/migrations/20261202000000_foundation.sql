-- Waypoint foundation schema.
-- Access model: there are no Supabase Auth users. The Next.js server verifies the
-- device token and PIN, then mints a short-lived JWT (role "authenticated") with
-- household_id, member_id (null for a household-only session) and member_role claims.
-- Every table has RLS; policies read those claims. Secrets (hashes, device tokens)
-- are only reachable with the service role, which never leaves the server.

create extension if not exists pgcrypto;

-- ---------- claim helpers ----------
create or replace function public.wp_household() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'household_id', '')::uuid
$$;

create or replace function public.wp_member() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'member_id', '')::uuid
$$;

create or replace function public.wp_is_adult() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'member_role', '') = 'adult'
$$;

-- ---------- core ----------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  passcode_hash text not null,
  created_at timestamptz not null default now()
);

create table public.crew_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  role text not null default 'adult' check (role in ('adult', 'kid')),
  is_captain boolean not null default false,
  crew_color text not null check (crew_color in ('violet','green','magenta','gold','sky','orange')),
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  google_calendar_id text,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null,
  unique (household_id, crew_color)
);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  device_token_hash text not null unique,
  label text,
  unlock_minutes int not null default 10080, -- 7 days on a personal phone
  counter_mode boolean not null default false,
  push_subscription jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

-- ---------- shared household data ----------
create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  list text not null default 'supply',
  checked boolean not null default false,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);
create index on public.list_items (household_id, list, checked);

create table public.usual_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  times_added int not null default 1,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null,
  unique (household_id, name)
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  ingredients text[] not null default '{}',
  tags text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

create table public.dinner_plan (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  date date not null,
  recipe_id uuid references public.recipes(id) on delete set null,
  free_text text,
  cook_id uuid references public.crew_members(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null,
  unique (household_id, date)
);

create table public.sims (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  category text not null check (category in ('strength','cardio','mobility','quick')),
  minutes int not null default 30,
  impact text not null default 'low' check (impact in ('low','med','high')),
  xp int not null default 40,
  moves jsonb not null default '[]',
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

create table public.calendar_cache (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  google_event_id text not null,
  member_id uuid references public.crew_members(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  title text not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null,
  unique (household_id, google_event_id)
);

-- ---------- personal data ----------
create table public.sim_schedule (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.crew_members(id) on delete cascade,
  date date not null,
  sim_id uuid references public.sims(id) on delete set null,
  is_rest boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null,
  unique (member_id, date)
);

create table public.sim_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.crew_members(id) on delete cascade,
  sim_id uuid references public.sims(id) on delete set null,
  completed_at timestamptz not null default now(),
  xp_awarded int not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

create table public.ration_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null unique references public.crew_members(id) on delete cascade,
  targets jsonb not null default '[]', -- [{name, unit, daily_goal}]
  rules jsonb not null default '[]',
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

create table public.ration_meals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.crew_members(id) on delete cascade,
  date date not null,
  slot text not null check (slot in ('breakfast','lunch','dinner','snack')),
  name text not null,
  amounts jsonb not null default '{}', -- {target name: amount}
  logged boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id uuid references public.crew_members(id) on delete cascade, -- null = whole household
  title text not null,
  due_at timestamptz,
  repeat_rule text, -- RRULE string, e.g. FREQ=WEEKLY;BYDAY=MO
  push boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null
);

-- ---------- row-level security ----------
alter table public.households      enable row level security;
alter table public.crew_members    enable row level security;
alter table public.devices         enable row level security;
alter table public.list_items      enable row level security;
alter table public.usual_items     enable row level security;
alter table public.recipes         enable row level security;
alter table public.dinner_plan     enable row level security;
alter table public.sims            enable row level security;
alter table public.calendar_cache  enable row level security;
alter table public.sim_schedule    enable row level security;
alter table public.sim_logs        enable row level security;
alter table public.ration_plans    enable row level security;
alter table public.ration_meals    enable row level security;
alter table public.alerts          enable row level security;

-- Nothing is exposed to anon. Hashes and device rows are service-role only.
revoke all on all tables in schema public from anon;
revoke all on public.households, public.crew_members, public.devices from authenticated;
grant select (id, name, created_at) on public.households to authenticated;
grant select (id, household_id, name, role, is_captain, crew_color, google_calendar_id, created_at)
  on public.crew_members to authenticated;

create policy household_read on public.households for select to authenticated
  using (id = wp_household());
create policy crew_read on public.crew_members for select to authenticated
  using (household_id = wp_household());

-- Shared tables: anyone in the household (kids included) can read and write.
do $$
declare t text;
begin
  foreach t in array array['list_items','usual_items','recipes','dinner_plan','sims','calendar_cache'] loop
    execute format(
      'create policy %1$s_household on public.%1$s for all to authenticated
         using (household_id = wp_household())
         with check (household_id = wp_household())', t);
  end loop;
end $$;

-- Personal tables: only the owner's PIN session.
do $$
declare t text;
begin
  foreach t in array array['sim_schedule','ration_plans','ration_meals'] loop
    execute format(
      'create policy %1$s_owner on public.%1$s for all to authenticated
         using (household_id = wp_household() and member_id = wp_member())
         with check (household_id = wp_household() and member_id = wp_member())', t);
  end loop;
end $$;

-- Sim logs: owner writes; the household can read them for XP totals.
create policy sim_logs_read on public.sim_logs for select to authenticated
  using (household_id = wp_household());
create policy sim_logs_write on public.sim_logs for insert to authenticated
  with check (household_id = wp_household() and member_id = wp_member());
create policy sim_logs_delete on public.sim_logs for delete to authenticated
  using (household_id = wp_household() and member_id = wp_member());

-- Alerts: household alerts are shared; private ones belong to their owner.
create policy alerts_access on public.alerts for all to authenticated
  using (household_id = wp_household() and (owner_id is null or owner_id = wp_member()))
  with check (household_id = wp_household() and (owner_id is null or owner_id = wp_member()));

-- Realtime for the live-synced tables.
alter publication supabase_realtime add table public.list_items, public.dinner_plan, public.alerts;

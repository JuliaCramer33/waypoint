-- Phase 7: Rations. A personal food library, a tap-to-log day, and a bento box.
-- Everything here is private to the person's own PIN session: not the household,
-- not other adults, not the counter.

create table public.ration_foods (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.crew_members(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null check (kind in ('breakfast','snack','lunch','drink')),
  bento text check (bento in ('protein','fiber','crunch','fat','treat')),
  protein numeric(5,1) not null default 0 check (protein between 0 and 200),
  fiber numeric(5,1) not null default 0 check (fiber between 0 and 100),
  serving text check (char_length(serving) <= 60),
  favorite boolean not null default false,
  created_at timestamptz not null default now()
);
create index ration_foods_member on public.ration_foods (member_id, kind);
alter table public.ration_foods enable row level security;
create policy ration_foods_owner on public.ration_foods for all to authenticated
  using (household_id = wp_household() and member_id = wp_member())
  with check (household_id = wp_household() and member_id = wp_member());

-- ration_meals becomes the day's log (logged = true) and the bento plan (slot 'bento', logged = false until eaten).
alter table public.ration_meals drop constraint ration_meals_slot_check;
alter table public.ration_meals add constraint ration_meals_slot_check
  check (slot in ('breakfast','morning','lunch','afternoon','dinner','drink','water','bento'));
alter table public.ration_meals
  add column food_id uuid references public.ration_foods(id) on delete set null,
  add column protein numeric(5,1) not null default 0 check (protein between 0 and 200),
  add column fiber numeric(5,1) not null default 0 check (fiber between 0 and 100),
  add column logged_at timestamptz,
  add constraint ration_meals_name_len check (char_length(name) between 1 and 80);
alter table public.ration_meals alter column created_by set default wp_member();
create index ration_meals_member_date on public.ration_meals (member_id, date);

-- ration_plans holds each person's goals.
alter table public.ration_plans
  add column protein_goal int not null default 95 check (protein_goal between 20 and 300),
  add column fiber_goal int not null default 25 check (fiber_goal between 5 and 80),
  add column water_goal int not null default 8 check (water_goal between 0 and 20),
  add column bento_days boolean not null default false;

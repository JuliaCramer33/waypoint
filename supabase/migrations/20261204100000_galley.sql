-- Phase 6: Galley. Low-effort family dinners, a week planner, thaw/crockpot
-- reminders, kid votes, and a store-aware grocery list.

-- Meals: effort instead of cuisine, a few short steps, and a thaw flag.
alter table public.recipes
  add column effort text not null default 'quick' check (effort in ('grab','quick','crockpot','cook')),
  add column steps text check (char_length(steps) <= 1000),
  add column thaw text check (char_length(thaw) <= 60),          -- what to pull from the freezer, e.g. "chicken"; null = nothing
  add constraint recipes_name_len check (char_length(name) between 1 and 80),
  add constraint recipes_ingredients_len check (cardinality(ingredients) <= 40);
alter table public.recipes alter column created_by set default public.wp_member();

-- A planned night can carry a mood even with no meal yet: 'busy' or 'energy'.
alter table public.dinner_plan
  add column mood text check (mood in ('busy','energy'));
alter table public.dinner_plan alter column created_by set default public.wp_member();

-- Thaw and crockpot reminders belong to a dinner and go away with it.
alter table public.alerts
  add column dinner_id uuid references public.dinner_plan(id) on delete cascade;
create index alerts_dinner on public.alerts (dinner_id);

-- Grown-ups plan; everyone (and the counter) can read.
drop policy recipes_household on public.recipes;
drop policy dinner_plan_household on public.dinner_plan;
create policy recipes_read on public.recipes for select to authenticated
  using (household_id = wp_household());
create policy recipes_write on public.recipes for all to authenticated
  using (household_id = wp_household() and coalesce(wp_is_adult(), false))
  with check (household_id = wp_household() and coalesce(wp_is_adult(), false));
create policy dinner_plan_read on public.dinner_plan for select to authenticated
  using (household_id = wp_household());
create policy dinner_plan_write on public.dinner_plan for all to authenticated
  using (household_id = wp_household() and coalesce(wp_is_adult(), false))
  with check (household_id = wp_household() and coalesce(wp_is_adult(), false));

-- Thumbs up or down from anyone in the crew; mostly so Eliza can say what she'll eat.
create table public.meal_votes (
  household_id uuid not null references public.households(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  member_id uuid not null default public.wp_member() references public.crew_members(id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (recipe_id, member_id)
);
alter table public.meal_votes enable row level security;
revoke all on public.meal_votes from anon;
grant select, insert, update, delete on public.meal_votes to authenticated;
create policy meal_votes_read on public.meal_votes for select to authenticated
  using (household_id = wp_household());
create policy meal_votes_own on public.meal_votes for all to authenticated
  using (household_id = wp_household() and member_id = wp_member())
  with check (household_id = wp_household() and member_id = wp_member());

-- Where things get bought. Remembered per item name; a list item carries this trip's store.
alter table public.usual_items
  add column store text,
  add column section text;
alter table public.list_items
  add column store text check (char_length(store) <= 40),
  add column section text check (char_length(section) <= 40),
  add column note text check (char_length(note) <= 80);

-- Adding an item now picks up its remembered store and section, and can carry a note ("for Tacos").
drop function if exists public.wp_add_list_item(text);
create or replace function public.wp_add_list_item(item_name text, item_note text default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  hh uuid := public.wp_household();
  me uuid := public.wp_member();
  clean text := regexp_replace(btrim(coalesce(item_name, '')), '\s+', ' ', 'g');
  clean_note text := nullif(left(btrim(coalesce(item_note, '')), 80), '');
  remembered public.usual_items;
  found_item public.list_items;
  new_item public.list_items;
begin
  if hh is null then
    raise exception 'not signed in to a household';
  end if;
  if clean = '' or char_length(clean) > 120 then
    raise exception 'item name must be 1 to 120 characters';
  end if;

  select * into found_item
  from public.list_items
  where household_id = hh and list = 'supply' and not checked and lower(name) = lower(clean)
  limit 1;
  if found then
    return jsonb_build_object('item', to_jsonb(found_item), 'existed', true);
  end if;

  select * into remembered from public.usual_items where household_id = hh and lower(name) = lower(clean);

  insert into public.list_items (household_id, name, created_by, store, section, note)
  values (hh, clean, me, remembered.store, remembered.section, clean_note)
  returning * into new_item;

  insert into public.usual_items (household_id, name, created_by)
  values (hh, clean, me)
  on conflict (household_id, lower(name))
  do update set times_added = public.usual_items.times_added + 1;

  return jsonb_build_object('item', to_jsonb(new_item), 'existed', false);
end
$$;
revoke all on function public.wp_add_list_item(text, text) from public, anon;
grant execute on function public.wp_add_list_item(text, text) to authenticated;

alter publication supabase_realtime add table public.recipes, public.meal_votes;

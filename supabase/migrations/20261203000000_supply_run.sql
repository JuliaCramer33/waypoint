-- Phase 2: Supply Run.
-- Usual suspects are matched case-insensitively ("Milk" and "milk" are one item).
alter table public.usual_items drop constraint if exists usual_items_household_id_name_key;
create unique index if not exists usual_items_household_lname
  on public.usual_items (household_id, lower(name));

-- Add an item in one round trip: skips duplicates that are still unchecked,
-- and counts the add toward the household's usual suspects.
-- Runs as the caller, so RLS applies; household and member come from the session token.
create or replace function public.wp_add_list_item(item_name text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  hh uuid := public.wp_household();
  me uuid := public.wp_member();
  clean text := regexp_replace(btrim(coalesce(item_name, '')), '\s+', ' ', 'g');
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

  insert into public.list_items (household_id, name, created_by)
  values (hh, clean, me)
  returning * into new_item;

  insert into public.usual_items (household_id, name, created_by)
  values (hh, clean, me)
  on conflict (household_id, lower(name))
  do update set times_added = public.usual_items.times_added + 1;

  return jsonb_build_object('item', to_jsonb(new_item), 'existed', false);
end
$$;

revoke all on function public.wp_add_list_item(text) from public, anon;
grant execute on function public.wp_add_list_item(text) to authenticated;

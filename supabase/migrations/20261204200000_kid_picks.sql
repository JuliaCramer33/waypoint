-- Kid picks: "eats it" (1), "her own version" (0, with a note) or "won't eat it" (-1).
-- Grown-ups can set them on a kid's behalf; everyone can still set their own.
alter table public.meal_votes drop constraint meal_votes_vote_check;
alter table public.meal_votes add constraint meal_votes_vote_check check (vote in (-1, 0, 1));
alter table public.meal_votes add column note text check (char_length(note) <= 80);
create policy meal_votes_adult on public.meal_votes for all to authenticated
  using (household_id = wp_household() and coalesce(wp_is_adult(), false))
  with check (household_id = wp_household() and coalesce(wp_is_adult(), false)
              and member_id in (select id from public.crew_members where household_id = wp_household()));

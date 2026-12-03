-- Phase 5: Training Sims.

-- A completed sim belongs to a calendar day in the person's own time zone.
alter table public.sim_logs add column on_date date not null default current_date;
create unique index sim_logs_one_per_day on public.sim_logs (member_id, sim_id, on_date);
create index sim_logs_member_date on public.sim_logs (member_id, on_date);

-- XP is awarded by wp_complete_sim() only, so nobody can log arbitrary XP.
drop policy if exists sim_logs_write on public.sim_logs;
revoke insert, update on public.sim_logs from authenticated;

alter table public.sims alter column created_by set default public.wp_member();
alter table public.sims add constraint sims_xp_range check (xp between 0 and 200);
alter table public.sims add constraint sims_minutes_range check (minutes between 1 and 240);
alter table public.sim_schedule alter column created_by set default public.wp_member();

/** Log a finished sim for the caller on their local day. Returns the XP awarded (0 if already logged). */
create or replace function public.wp_complete_sim(p_sim uuid, p_on_date date)
returns int
language plpgsql security definer set search_path = '' as $$
declare s public.sims; me uuid := public.wp_member(); n int;
begin
  if me is null then raise exception 'PIN session required' using errcode = '42501'; end if;
  if p_on_date not between current_date - 2 and current_date + 2 then
    raise exception 'date out of range' using errcode = '22008';
  end if;
  select * into s from public.sims where id = p_sim and household_id = public.wp_household();
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  insert into public.sim_logs (household_id, member_id, sim_id, on_date, xp_awarded, created_by)
  values (s.household_id, me, s.id, p_on_date, s.xp, me)
  on conflict (member_id, sim_id, on_date) do nothing;
  get diagnostics n = row_count;
  return case when n > 0 then s.xp else 0 end;
end $$;

revoke all on function public.wp_complete_sim(uuid, date) from public, anon;
grant execute on function public.wp_complete_sim(uuid, date) to authenticated;

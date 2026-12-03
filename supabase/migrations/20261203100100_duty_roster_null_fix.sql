-- Fix: on the counter (no PIN) wp_member() is null, which made the permission
-- check in wp_set_duty_done() evaluate to null and pass. Null now means "no".
-- (Already folded into 20261203100000_duty_roster.sql for fresh installs.)
create or replace function public.wp_set_duty_done(p_duty uuid, p_done boolean, p_on_date date default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare d public.duties;
begin
  select * into d from public.duties where id = p_duty and household_id = public.wp_household();
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if not coalesce(public.wp_is_adult() or d.assignee_id is null or d.assignee_id = public.wp_member(), false) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if d.kind = 'chore' then
    if p_on_date is null then raise exception 'p_on_date required for chores'; end if;
    if p_done then
      insert into public.duty_logs (household_id, duty_id, member_id, on_date, xp, created_by)
      values (d.household_id, d.id, coalesce(d.assignee_id, public.wp_member()), p_on_date, d.xp, public.wp_member())
      on conflict (duty_id, on_date) do nothing;
    else
      delete from public.duty_logs where duty_id = d.id and on_date = p_on_date;
    end if;
    return case when p_done then d.xp else 0 end;
  end if;

  update public.duties
     set done_at = case when p_done then now() else null end,
         done_by = case when p_done then public.wp_member() else null end
   where id = d.id;
  return 0;
end $$;

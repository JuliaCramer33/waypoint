-- Phase 4: Duty Roster. To-dos, recurring chores (with XP) and homework.

create table public.duties (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  kind text not null default 'todo' check (kind in ('todo','chore','homework')),
  title text not null check (length(title) between 1 and 160),
  assignee_id uuid references public.crew_members(id) on delete cascade, -- null = the whole household
  due_on date,                                   -- to-dos and homework; null = no date
  repeat_days smallint[] not null default '{}',  -- chores: 0 = Sunday … 6; empty = every day
  subject text,                                  -- homework
  notes text,
  xp int not null default 0 check (xp between 0 and 500),
  done_at timestamptz,                           -- to-dos and homework (chores log per day)
  done_by uuid references public.crew_members(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid default public.wp_member() references public.crew_members(id) on delete set null,
  check (repeat_days <@ array[0,1,2,3,4,5,6]::smallint[])
);
create index duties_household_due on public.duties (household_id, due_on);

-- One row per chore per day it was done. XP goes to the assignee (or the doer for household chores).
create table public.duty_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  duty_id uuid not null references public.duties(id) on delete cascade,
  member_id uuid references public.crew_members(id) on delete set null,
  on_date date not null,
  xp int not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.crew_members(id) on delete set null,
  unique (duty_id, on_date)
);

alter table public.duties enable row level security;
alter table public.duty_logs enable row level security;
revoke all on public.duties, public.duty_logs from anon;

-- The roster is shared: everyone in the household (and the counter) can see it.
create policy duties_read on public.duties for select to authenticated
  using (household_id = wp_household());
-- Adding: adults assign anyone; kids (and the counter) only themselves or the household.
create policy duties_insert on public.duties for insert to authenticated
  with check (
    household_id = wp_household()
    and created_by is not distinct from wp_member()
    and (wp_is_adult() or assignee_id is null or assignee_id = wp_member())
  );
-- Editing and deleting: adults, or whoever the duty belongs to, or whoever added it.
create policy duties_update on public.duties for update to authenticated
  using (household_id = wp_household()
         and (wp_is_adult() or assignee_id = wp_member() or created_by = wp_member() or assignee_id is null))
  with check (household_id = wp_household()
         and (wp_is_adult() or assignee_id is null or assignee_id = wp_member()));
create policy duties_delete on public.duties for delete to authenticated
  using (household_id = wp_household()
         and (wp_is_adult() or assignee_id = wp_member() or created_by = wp_member()));

create policy duty_logs_read on public.duty_logs for select to authenticated
  using (household_id = wp_household());
-- No direct writes to duty_logs: wp_set_duty_done() below is the only way in.

/**
 * Mark a duty done or not done. For chores, on_date says which day.
 * Same permission as editing the duty: adults, the assignee, or anyone for a
 * household duty. Returns the XP the chore awards (0 otherwise).
 */
create or replace function public.wp_set_duty_done(p_duty uuid, p_done boolean, p_on_date date default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare d public.duties;
begin
  select * into d from public.duties where id = p_duty and household_id = public.wp_household();
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  -- coalesce: on the counter wp_member() is null, and null must mean "no", not "unknown".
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

revoke all on function public.wp_set_duty_done(uuid, boolean, date) from public, anon;
grant execute on function public.wp_set_duty_done(uuid, boolean, date) to authenticated;
grant select, insert, update, delete on public.duties to authenticated;
grant select on public.duty_logs to authenticated;

alter publication supabase_realtime add table public.duties, public.duty_logs;

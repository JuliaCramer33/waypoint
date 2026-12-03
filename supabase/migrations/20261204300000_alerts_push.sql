-- Phase 8: Ship's Alerts + push.

-- One row per phone/browser that said yes to notifications.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.crew_members(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  tz text not null default 'UTC' check (char_length(tz) <= 64),   -- the device's IANA time zone, for quiet hours
  quiet_start smallint not null default 21 check (quiet_start between 0 and 23),
  quiet_end smallint not null default 7 check (quiet_end between 0 and 23),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (household_id = wp_household() and member_id = wp_member())
  with check (household_id = wp_household() and member_id = wp_member());

-- What has already been sent, so a reminder goes out once per device. Server-only.
create table public.push_log (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;

-- An alert is finished pushing once every device has had it (or it went stale).
alter table public.alerts add column pushed_at timestamptz;
alter table public.alerts alter column created_by set default public.wp_member();
alter table public.alerts alter column push set default true;
alter table public.alerts add constraint alerts_title_len check (char_length(title) between 1 and 160);
alter table public.alerts add constraint alerts_repeat_rule check (repeat_rule is null or repeat_rule ~ '^FREQ=(DAILY|WEEKLY(;BYDAY=(SU|MO|TU|WE|TH|FR|SA)(,(SU|MO|TU|WE|TH|FR|SA))*)?)$');
create index alerts_push_due on public.alerts (due_at) where push and done_at is null and pushed_at is null;

-- Duty reminders (3 days and 1 day before the due date) can be turned off per duty.
alter table public.duties add column remind boolean not null default true;

-- The time zone an alert was set in, so repeats land at the same local time (DST included).
alter table public.alerts add column tz text not null default 'UTC' check (char_length(tz) <= 64);

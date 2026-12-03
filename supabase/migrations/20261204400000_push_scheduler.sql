-- Phase 8: server-generated push keys and the every-5-minutes scheduler.
-- No secret ever leaves the server: the app makes its own Web Push keys on first
-- use (stored here, unreadable by any signed-in role), and the scheduler's shared
-- secret is generated inside Vault.

create table public.app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

create extension if not exists pg_net;
create extension if not exists pg_cron;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_cron_secret', 'Shared secret for /api/push/tick');

create or replace function public.wp_cron_secret()
returns text language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret' limit 1
$$;
revoke all on function public.wp_cron_secret() from public, anon, authenticated;
grant execute on function public.wp_cron_secret() to service_role;

select cron.schedule(
  'waypoint-push-tick',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://waypoint-juliacramer33.vercel.app/api/push/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret' limit 1)
    ),
    body := '{}'::jsonb
  )
  $$
);

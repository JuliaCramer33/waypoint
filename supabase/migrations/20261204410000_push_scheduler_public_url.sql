-- The -juliacramer33 alias sits behind Vercel login; the scheduler calls the public production domain.
select cron.unschedule('waypoint-push-tick');
select cron.schedule(
  'waypoint-push-tick',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://waypoint-sigma-ivory.vercel.app/api/push/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret' limit 1)
    ),
    body := '{}'::jsonb
  )
  $$
);

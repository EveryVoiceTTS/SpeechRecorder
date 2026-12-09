-- The daily snapshot's request gave up after pg_net's default 5 seconds
-- (found 2026-12-09: net._http_response showed "Timeout of 5000 ms reached"),
-- while the broker takes longer to write every clip's record. Wait up to five
-- minutes instead, longer than an Edge Function may run, so the response (and
-- any error) is recorded in net._http_response.
--
-- cron.schedule with an existing job name replaces that job's command.

select cron.schedule(
  'daily-storage-snapshot',
  '0 9 * * *', -- 09:00 UTC, the middle of the night in North America
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/storage',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-snapshot-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'snapshot_secret')
    ),
    body := '{"action": "snapshot"}'::jsonb,
    timeout_milliseconds := 300000
  );
  $$
);

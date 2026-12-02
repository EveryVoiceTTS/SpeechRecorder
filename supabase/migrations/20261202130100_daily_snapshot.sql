-- Runs the storage broker's daily snapshot (decided 2026-12-02): every clip with
-- its review, the prompt and dataset lists, and the speaker id -> display name
-- mapping, written to the community's storage so it stays usable even if this
-- site goes away. The broker keeps the last 30 snapshots.
--
-- Needs two Vault secrets, set once per project (see the setup guide):
--   project_url     -- https://<ref>.supabase.co
--   snapshot_secret -- the same value as the broker's SNAPSHOT_SECRET
-- Without them the job runs but its request fails, and nothing is written.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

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
    body := '{"action": "snapshot"}'::jsonb
  );
  $$
);

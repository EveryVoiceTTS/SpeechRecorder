-- The storage broker's connection to a coordinator's Google Drive (decided
-- 2026-12-02: the coordinator connects once and the server keeps the token).
-- See supabase/functions/storage/backends/drive.ts.
--
-- The refresh token is kept encrypted in Supabase Vault; this table only
-- points at it. Only the service role (the broker) can read or change either.

create table public.storage_connection (
  -- One row per kind of connection; only 'google_drive' so far.
  provider text primary key check (provider in ('google_drive')),
  -- The community's folder in that Drive, created by the broker on connecting.
  root_folder_id text not null,
  -- The Google account that granted access, to show on the Admin page.
  account_email text not null,
  connected_by uuid not null references public.profile (id),
  connected_at timestamptz not null default now(),
  -- vault.secrets.id of the refresh token.
  refresh_token_secret_id uuid not null
);

alter table public.storage_connection enable row level security;
-- No policies: nobody but the service role (which bypasses RLS) gets rows.
revoke all on public.storage_connection from public, anon, authenticated;
grant select, insert, update, delete on public.storage_connection to service_role;

-- Saves (or replaces) the Google Drive connection and its refresh token.
create function public.save_drive_connection(
  p_refresh_token text,
  p_root_folder_id text,
  p_account_email text,
  p_connected_by uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  select refresh_token_secret_id into v_secret_id
  from public.storage_connection
  where provider = 'google_drive';

  if v_secret_id is null then
    v_secret_id := vault.create_secret(
      p_refresh_token,
      'google_drive_refresh_token',
      'The storage broker''s Google Drive refresh token'
    );
  else
    perform vault.update_secret(v_secret_id, p_refresh_token);
  end if;

  insert into public.storage_connection as c (
    provider, root_folder_id, account_email, connected_by, connected_at,
    refresh_token_secret_id
  )
  values (
    'google_drive', p_root_folder_id, p_account_email, p_connected_by, now(),
    v_secret_id
  )
  on conflict (provider) do update set
    root_folder_id = excluded.root_folder_id,
    account_email = excluded.account_email,
    connected_by = excluded.connected_by,
    connected_at = excluded.connected_at,
    refresh_token_secret_id = excluded.refresh_token_secret_id;
end;
$$;

-- The Google Drive connection with its refresh token, or no row.
create function public.drive_connection()
returns table (
  root_folder_id text,
  account_email text,
  connected_by uuid,
  connected_at timestamptz,
  refresh_token text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.root_folder_id, c.account_email, c.connected_by, c.connected_at,
    s.decrypted_secret
  from public.storage_connection c
  join vault.decrypted_secrets s on s.id = c.refresh_token_secret_id
  where c.provider = 'google_drive';
$$;

revoke execute on function public.save_drive_connection(text, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function public.drive_connection()
  from public, anon, authenticated;
grant execute on function public.save_drive_connection(text, text, text, uuid)
  to service_role;
grant execute on function public.drive_connection() to service_role;

---
sidebar_position: 2
title: Setting up Supabase
---

# Setting up Supabase

Each SpeechRecorder deployment needs its own Supabase project, which provides
user accounts (Supabase Auth) and the application database (prompts, clip
records, skips, and review decisions). Audio itself is stored by the storage
backend chosen in `community-config.yaml`, not in the database.

This guide creates a new project, applies the schema, and connects the app to
it.

## Before you start

- **Supabase CLI.** See the
  [installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started).
  On macOS without Homebrew, download the `darwin_arm64` (Apple silicon) or
  `darwin_amd64` archive from the
  [CLI releases page](https://github.com/supabase/cli/releases), check it
  against `checksums.txt`, and put the `supabase` binary on your `PATH`.
- **Direct database access.** `supabase link` and `supabase db push` connect
  to Postgres on ports 5432 and 6543. Some VPNs and firewalls block these
  ports, which shows up as a `Connection timed out` error. Disconnect from the
  VPN, or use a network that allows them.

## 1. Create the project

Create a project in the [Supabase dashboard](https://supabase.com/dashboard)
(**New project**), or with `supabase projects create`. Choose a region close
to the community.

Note two values for later:

- **Project ref**: the 20-letter ID in the dashboard URL
  (`supabase.com/dashboard/project/<ref>`).
- **Database password**: set when creating the project. You can reset it
  under **Project Settings → Database**.

## 2. Apply the schema

The schema lives in `supabase/migrations/`. From the repository root:

```bash
supabase login
supabase link --project-ref <ref>   # asks for the database password
supabase db push                    # applies every migration in supabase/migrations/
```

`supabase migration list --linked` should then show every migration as
applied to the remote database.

:::danger

`supabase db reset --linked` **deletes everything** in the linked project,
including all user accounts, and then reapplies the migrations. Only use it on
a throwaway project, never on one with real recordings or users.

:::

## 3. Turn off self sign-up

Users are created by a coordinator; people can't register themselves. Hosted
Supabase projects allow sign-up by default, and the app's publishable key is
public (it's in `community-config.yaml`), so leaving sign-up on would let
anyone create an account and receive a speaker profile.

In the dashboard, go to **Authentication → Sign In / Providers** and turn off
**Allow new users to sign up**.

`supabase/config.toml` also sets `enable_signup = false`, but that file only
configures a local Supabase stack unless it's pushed with
`supabase config push`.

## 4. Create the first coordinator

There's no user-management screen yet, so the first account is set up by
hand:

1. In the dashboard, go to **Authentication → Users → Add user** and create
   the account with an email and password. A database trigger automatically
   gives every new user a `profile` row with the `speaker` role.
2. In the **SQL Editor**, give the account the coordinator role:

   ```sql
   update public.profile
   set roles = array['speaker', 'coordinator']
   where username = 'coordinator@example.org';
   ```

The available roles are `speaker`, `reviewer`, `coordinator`, and `operator`.
Create other users the same way until coordinator user management is built.

## 5. Load prompts

There's no prompt upload page yet. Add rows with the dashboard's **Table
Editor** (which can import CSV files) or the **SQL Editor**, in this order,
since each table refers to the ones before it:

1. `language`: e.g. `id = 'en'`, `display_name = 'English'`.
2. `category` (optional): themes or kinds of prompt, e.g. `nature`.
3. `dataset`: one row per batch of prompts. `created_by` must be an existing
   user's ID, so do this after step 4.
4. `prompt`: the text speakers read, each with a `language_id` and
   `dataset_id`. Use `external_id` for an identifier from another system, if
   you need to link recordings back to it.

For example:

```sql
insert into public.language (id, display_name) values ('en', 'English');

insert into public.dataset (id, name, created_by)
select 'starter', 'Starter prompts', id
from public.profile where username = 'coordinator@example.org';

insert into public.prompt (text, language_id, dataset_id) values
  ('The quick brown fox jumps over the lazy dog.', 'en', 'starter'),
  ('How are you today?', 'en', 'starter');
```

## 6. Connect the app

In the deployment's `community-config.yaml`, set the `authentication` block to
the project's URL and **publishable** key, found under
**Project Settings → API Keys**:

```yaml
authentication:
  type: supabase
  url: https://<ref>.supabase.co
  publishable_key: sb_publishable_...
```

:::warning

Never put the **secret** (service-role) key in `community-config.yaml`. The
file is served publicly, and the secret key bypasses every access rule in the
database.

:::

Then start the app and sign in as the coordinator.

## Later

Once password reset or email invites are built, add the deployed site's
address under **Authentication → URL Configuration** (Site URL and Redirect
URLs) so emailed links point to the right place.

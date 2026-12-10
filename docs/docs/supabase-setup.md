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

## 3. Deploy the accounts function

People get accounts through invite links instead of signing up themselves, and
Supabase never sends them an email. A small server-side function in this repository
(`supabase/functions/accounts`) creates and manages those accounts. Deploy it once:

```bash
supabase functions deploy accounts
```

If Docker isn't installed, add `--use-api`. Supabase supplies the keys the function
needs; there's nothing to configure. Edge Functions are included in every Supabase
plan, and this one runs once per sign-up, approval, or password reset.

## 4. Turn off self sign-up

Users are created by a [**coordinator**](./using/index.md#coordinator); people can't register themselves. Hosted
Supabase projects allow sign-up by default, and the app's publishable key is
public (it's in `community-config.yaml`), so leaving sign-up on would let
anyone create an account and receive a speaker profile.

In the dashboard, go to **Authentication → Sign In / Providers** and turn off
**Allow new users to sign up**.

`supabase/config.toml` also sets `enable_signup = false`, but that file only
configures a local Supabase stack unless it's pushed with
`supabase config push`.

## 5. Create the first coordinator

The first coordinator is set up by hand. Everyone else is invited from the app (see
[People and activity](./using/people-and-activity.md)).

1. In the dashboard, go to **Authentication → Users → Add user** and create
   the account with an email and password. A database trigger automatically
   gives every new user a `profile` row with the `speaker` role.
2. In the **SQL Editor**, give the account the coordinator role:

   ```sql
   update public.profile
   set roles = array['speaker', 'coordinator']
   where username = 'coordinator@example.org';
   ```

Sign in with that email address. (Invited people sign in with a username instead.)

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

### Recording storage

Then choose where recordings are saved, and deploy the storage broker: see
[Storage options](./storage.md). Supabase Storage in this same project is the
simplest choice.

If the app shows **"The app couldn't start"**, its `community-config.yaml` is
missing or invalid, or (in a production build) has no `authentication` block: the
message says which. Production builds won't run without sign-in, because
recordings would only be kept in the browser's memory.

## 7. Load prompts and invite people

Sign in as the coordinator, then:

1. Load prompts on the **Prompts** page: see
   [Managing prompts](./using/managing-prompts.md).
2. Invite [**speakers**](./using/index.md#speaker) and [**reviewers**](./using/index.md#reviewer) from the **Admin** page: see
   [People and activity](./using/people-and-activity.md).

[Using SpeechRecorder](./using/index.md) describes every page of the app.

## Later

If email-based features are ever added (for example, Supabase's own password reset
emails), add the deployed site's
address under **Authentication → URL Configuration** (Site URL and Redirect
URLs) so emailed links point to the right place.

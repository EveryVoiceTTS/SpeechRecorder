---
sidebar_position: 6
title: Setting up by hand
---

# Setting up by hand

[Setting up a site](./supabase-setup.md) does most of the work with a setup
script. This page explains each step the script takes, and how to do it
yourself: to understand what it changes, to fix a step that failed, or to set up
a site without the script.

## Before you start

- **A Supabase account**, at [supabase.com](https://supabase.com).
- **The Supabase CLI**, signed in with `supabase login`. See Supabase's
  [installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started);
  on macOS, `brew install supabase/tap/supabase`. The setup script needs version 3
  (or 2.122.0 or newer).
- **A copy of the [SpeechRecorder](https://github.com/EveryVoiceTTS/SpeechRecorder)
  repository**, or the folder of one of its
  [releases](https://github.com/EveryVoiceTTS/SpeechRecorder/releases). The
  commands below run from its root.

## The setup script

The script is `scripts/setup-site.sh` in the repository, and `setup-site.sh` in
each release. The starter's `setup.sh` downloads the release named in
`speech-recorder-version` and runs it. From the repository:

```bash
scripts/setup-site.sh --config config/community-config.yaml
```

Its options:

- `--check` prints only the report, and changes nothing.
- `--project-ref <supabase_project_ref>` chooses the project, instead of the linked one.
- `--config <file>` chooses the `community-config.yaml` to fill in and check.
- `--site <url>` also checks that the published site serves this config. The
  starter's `./setup.sh --check` adds this itself.

And its environment variables:

- `SUPABASE_ACCESS_TOKEN`, a
  [personal access token](https://supabase.com/dashboard/account/tokens), lets it
  turn off self sign-up itself, instead of asking you to.
- `COORDINATOR_EMAIL` and `COORDINATOR_PASSWORD` let the report sign in, to check
  that the storage broker reaches the storage.

It never prints a secret.

## 1. Create the project

Create a project in the [Supabase dashboard](https://supabase.com/dashboard)
(**New project**), or with `supabase projects create`. Choose a region close
to the community.

Note two values for later:

- **Project ref**: the 20-letter ID in the dashboard URL
  (`supabase.com/dashboard/project/<supabase_project_ref>`).
- **Database password**: set when creating the project. You can reset it
  under **Project Settings → Database**.

## 2. Apply the schema

The schema lives in `supabase/migrations/`. From the repository root:

```bash
supabase login
supabase link --project-ref <supabase_project_ref>   # asks for the database password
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
2. In the **SQL Editor**, give the account every role, so it can do everything
   in the app:

   ```sql
   update public.profile
   set roles = array['speaker', 'reviewer', 'coordinator', 'operator']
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
  url: https://<supabase_project_ref>.supabase.co
  publishable_key: sb_publishable_...
```

:::warning

Never put the **secret** (service-role) key in `community-config.yaml` or anywhere else public facing.
The secret key bypasses every access rule in the database and should be kept very safe.

:::

### Recording storage

Then choose where recordings are saved, deploy the storage broker, and set up
the daily snapshot: see [Storage options](./storage.md). Supabase Storage in this
same project is the simplest choice. Finally, publish the site: commit the config
to your copy of the starter (see [Publish](./supabase-setup.md#7-publish)), or see
[Other hosting](./hosting.md).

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

[Using the EveryVoice SpeechRecorder](./using/index.md) describes every page of the app.

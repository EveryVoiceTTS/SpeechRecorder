---
sidebar_position: 2
title: Setting up Supabase
---

# Setting up Supabase

Each EveryVoice SpeechRecorder deployment needs its own Supabase project, which provides
user accounts (Supabase Auth) and the application database (prompts, clip
records, skips, and review decisions). Audio itself is stored by the storage
backend chosen in `community-config.yaml`, not in the database.

This guide creates a new project, applies the schema, and connects the app to
it.

## Pricing

The EveryVoice SpeechRecorder software is free, open-source software distributed under an MIT license.
Hosting the site, could incur costs, however we have tried to design the site to be inexpensive to run.
As of writing (December 2026), many sites will be able to simply use the Supabase
**Free** plan. It includes, per project, a 500 MB database, 1 GB of file storage,
5 GB of data transfer ("egress") a month and 500,000 Edge Function calls a month,
which is plenty for accounts, prompts and review decisions.

Two limits are worth knowing about:

- **Free projects are paused after a week of inactivity.** A paused site stops
  working until someone restores the project from the Supabase dashboard. If
  speakers might go more than a week without recording, consider a paid plan. Alternatively,
  the Supabase administrator could go into the Supabase dashboard and restart the project after
  a week of inactivity.
- **Recordings are large.** At 44.1 kHz, 1 GB holds only about three hours of
  audio, and downloading a large export can use up the month's egress. Keep
  recordings in Supabase Storage only for small or trial projects, save them
  elsewhere (see [Storage options](./storage.md), or upgrade to the Supabase Pro plan).

The **Pro** plan (from US$25 a month) is never paused, and includes 8 GB of
database disk, 100 GB of file storage (around 300 hours of audio at 44.1 kHz) and
250 GB of egress a month. Its spend cap is on by default: usage beyond these
amounts is limited rather than charged, unless you turn the cap off.

Prices and limits change: check [Supabase's pricing page](https://supabase.com/pricing)
before choosing.

## Before you start

- **A Supabase account**, at [supabase.com](https://supabase.com).
- **The Supabase CLI.** See Supabase's
  [installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started);
  on macOS, `brew install supabase/tap/supabase`.
- **A copy of this repository.** The commands below run from its root.

## The setup script

Steps 2 to 6 below can be done with one command. First create the project
(step 1) and run `supabase login`. Then, from a copy of the
[speech-recorder-starter](https://github.com/EveryVoiceTTS/speech-recorder-starter)
template (see [Hosting the app](./hosting.md)):

```bash
./setup.sh
```

or from a copy of this repository:

```bash
scripts/setup-site.sh --config config/community-config.yaml
```

It links the project, applies the schema, deploys both functions, sets up
storage (Supabase Storage, or checks the secrets for another option), sets up
the daily snapshot's secret, turns off self sign-up, creates the first
coordinator, and fills in the Supabase details in `community-config.yaml`. Each
step is skipped if it's already done, so it's safe to run again, for example
after updating to a newer release.

It ends with a report that checks each part on the project itself:

```
== Report for https://<ref>.supabase.co
  ✓ All 21 migrations are applied
  ✓ The accounts function is deployed
  ✓ The storage function is deployed
  ✓ Storage is set up for supabase
  ✓ The daily snapshot's secrets are set, and match
  ✓ The daily snapshot is scheduled
  ✓ Self sign-up is off
  ✓ There's at least one coordinator (1)
  ✓ The storage broker refuses requests without a sign-in
  ✓ The storage broker can reach the storage
  ✓ config/community-config.yaml is valid, with this project's url and publishable key
  - Published site not checked (give --site <url> to check it)
```

Run it with `--check` to print only the report, without changing anything. Add
`--site https://<your site>` to also check the published site, and set
`COORDINATOR_EMAIL` and `COORDINATOR_PASSWORD` to check that recordings can
reach the storage. It never prints a secret.

To turn off self sign-up itself, the script needs a
[personal access token](https://supabase.com/dashboard/account/tokens) in
`SUPABASE_ACCESS_TOKEN`; without one, it tells you where to switch it off in the
dashboard and waits.

The steps below explain what the script does, and how to do each one by hand.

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

Never put the **secret** (service-role) key in `community-config.yaml` or anywhere else public facing.
The secret key bypasses every access rule in the database and should be kept very safe.

:::

### Recording storage

Then choose where recordings are saved, and deploy the storage broker: see
[Storage options](./storage.md). Supabase Storage in this same project is the
simplest choice. Finally, publish the site: see [Hosting the app](./hosting.md).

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

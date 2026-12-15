---
sidebar_position: 2
title: Setting up a site
---

# Setting up a site

This guide sets up a community's site from start to finish:

- the site itself, published for free on **GitHub Pages**;
- a **Supabase** project, which holds accounts, prompts and reviews, and saves the
  recordings.

It takes about half an hour. Most of the work is done by a setup script, which
ends by checking that every part works.

## Before you start

You'll need:

- a [GitHub](https://github.com) account;
- a [Supabase](https://supabase.com) account. Many sites can use the free plan:
  see [What it costs](#what-it-costs);
- a computer running macOS or Linux, with a terminal. On Windows, use
  [WSL](https://learn.microsoft.com/windows/wsl/install).

## 1. Make your copy of the starter

The [speech-recorder-starter](https://github.com/EveryVoiceTTS/speech-recorder-starter)
template holds everything a site needs, apart from your settings. On its page,
select **Use this template → Create a new repository**, and give it a name, such
as `speech-recorder`.

:::info[Remember these]

The rest of this guide refers to two names from this step:

- `<owner>`: the account or organization that owns your new repository, such
  as `my-community`;
- `<repository>`: the name you gave it, such as `speech-recorder`.

Your repository's address is `https://github.com/<owner>/<repository>`.

:::

**Public or private?** Public is safe, and it's free. The repository only holds
settings that the published site shows every visitor anyway:

- your community's name and contact email;
- your Supabase project's address and **publishable** key. This key only allows
  what the database's rules allow: people still have to sign in.

Secrets never go in the repository: the setup script keeps them in Supabase.

Commits do show their author's name and email address. To keep yours private,
turn on **Keep my email addresses private** in your GitHub
[email settings](https://github.com/settings/emails).

A private repository needs a paid GitHub plan (Pro, Team or Enterprise) to
publish with Pages. Even then, the site itself is public; only the settings and
their history are hidden.

## 2. Turn on GitHub Pages

In your new repository, go to **Settings → Pages**, and under **Build and
deployment** set **Source** to **GitHub Actions**.

To use your own domain, such as `record.example.org`, add it under **Custom
domain** on the same page. Otherwise, the site's address will be
`https://<owner>.github.io/<repository>/`.

## 3. Create a Supabase project

In the [Supabase dashboard](https://supabase.com/dashboard), select **New
project**. Choose a region close to the community, and set a database password.

:::info[Remember these]

The setup script asks for two values from this step:

- `<database_password>`: the password you just set. Keep it somewhere safe,
  such as a password manager. If you lose it, you can reset it under **Project
  Settings → Database**.
- `<supabase_project_ref>`: your project's 20-letter ID. It's in the dashboard's
  address once the project is created:
  `supabase.com/dashboard/project/<supabase_project_ref>`.

:::

## 4. Install the tools

You'll need these programs:

- **Git**, to copy your repository to your computer. On macOS, run
  `xcode-select --install`.
- **[Node.js](https://nodejs.org)**, version 20 or newer.
- **The Supabase CLI.** On macOS, run `brew install supabase/tap/supabase`. For
  other systems, see Supabase's
  [installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started).
  The setup script needs version 3 (or 2.122.0 or newer); `supabase --version` shows
  which you have.

Then sign in to Supabase:

```bash
supabase login
```

## 5. Run the setup script

Copy your repository to your computer, and run its setup script:

```bash
git clone https://github.com/<owner>/<repository>.git
cd <repository>
./setup.sh
```

The script asks for:

- your `<supabase_project_ref>`, from [step 3](#3-create-a-supabase-project);
- your `<database_password>`, from the same step;
- **where to save recordings.** Supabase Storage is the simplest, and the script
  sets it up for you. To use S3, WebDAV or Google Drive, see
  [Using other storage](#using-other-storage);
- to turn off **self sign-up** in the dashboard, so that only coordinators can
  create accounts. The script shows you where, and waits;
- the **email address and password** of the first account: you. It gets every
  role (speaker, reviewer, coordinator and operator), so you can use every page
  of the app.

It then sets up the database, functions and storage, and fills in your Supabase
details in `config/community-config.yaml`. It ends with a report that checks each
part:

```
== Report for https://<supabase_project_ref>.supabase.co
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

All checks passed.
```

If a check fails, the report says what to do. You can run `./setup.sh` again at
any time: it skips whatever is already done.

### Using other storage

To save recordings in S3-compatible storage, WebDAV or Google Drive, choose it
when the script asks. Then follow that option's part of
[Storage options](./storage.md), but only run its `supabase secrets set`
command, adding `--project-ref <supabase_project_ref>`. Finally, run `./setup.sh` again: it
deploys the storage function, and checks that all the settings are there.

## 6. Name your site

Open `config/community-config.yaml` and set at least your community's `name`,
and a `contact_email`, which the sign-in page shows for questions. The file
explains its other settings, such as the languages and a font for the prompts.

## 7. Publish

Save the settings to GitHub:

```bash
git add config
git commit -m "Set up our site"
git push
```

Pushing publishes the site. Follow it in your repository's **Actions** tab: it
takes about a minute.

If the run stops at **Check community-config.yaml**, its log says which settings
to fix. Fix them, then commit and push again.

## 8. Open your site

Your repository's page shows the site's address in two places:

- on the right, under **Deployments**: select **github-pages**;
- in the summary of each **Publish the site** run, in the **Actions** tab.

To show the address at the top of the repository's page too, select the ⚙ next
to **About**, and tick **Use your GitHub Pages website**.

Open the site and sign in as the coordinator. To check that everything works,
including the published site, run:

```bash
./setup.sh --check
```

## 9. Add prompts and invite people

1. Load prompts on the **Prompts** page: see
   [Managing prompts](./using/managing-prompts.md).
2. Invite [**speakers**](./using/index.md#speaker) and
   [**reviewers**](./using/index.md#reviewer) from the **Admin** page: see
   [People and activity](./using/people-and-activity.md).

[Using the EveryVoice SpeechRecorder](./using/index.md) describes every page of
the app.

## Updating your site

Each [release](https://github.com/EveryVoiceTTS/SpeechRecorder/releases) of the
app has a version number, such as `v0.1.0`. To move to a newer one:

1. Change the version in your repository's `speech-recorder-version` file.
2. Run `./setup.sh`. It applies the release's database changes and redeploys
   the functions, then checks that everything works.
3. Commit and push. This publishes the new version of the app.

## Other ways to set up a site

- [Setting up by hand](./manual-setup.md) explains each step the script takes,
  and how to do it yourself.
- [Other hosting](./hosting.md) covers running the site on your own server or on
  another host, instead of GitHub Pages.

## What it costs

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
- **Recordings are large.** At 48 kHz, 1 GB holds only about three hours of
  audio, and downloading a large export can use up the month's egress. Keep
  recordings in Supabase Storage only for small or trial projects, save them
  elsewhere (see [Storage options](./storage.md), or upgrade to the Supabase Pro plan).

The **Pro** plan (from US$25 a month) is never paused, and includes 8 GB of
database disk, 100 GB of file storage (around 290 hours of audio at 48 kHz) and
250 GB of egress a month. Its spend cap is on by default: usage beyond these
amounts is limited rather than charged, unless you turn the cap off.

Prices and limits change: check [Supabase's pricing page](https://supabase.com/pricing)
before choosing.

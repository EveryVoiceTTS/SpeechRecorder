---
sidebar_position: 3.5
title: Hosting the app
---

# Hosting the app

Once your [Supabase project](./supabase-setup.md) and
[storage](./storage.md) are set up, the app itself needs a web address. The app
is a set of plain files, and each community's settings are a single file,
`config/community-config.yaml`, read when the page opens. So the same files work
for every community, and any service that serves files can host them.

Whichever way you host it, the site must use **HTTPS**: browsers only let a page
use the microphone over a secure connection.

## On GitHub Pages (recommended)

GitHub Pages hosts the site for free, with HTTPS, and there's no server to look
after. The
[speech-recorder-starter](https://github.com/EveryVoiceTTS/speech-recorder-starter)
template holds everything a site needs, apart from your settings:

1. On the template's page, select **Use this template → Create a new
   repository**, and make it **public**.
2. Fill in `config/community-config.yaml` in your copy: at least your community's
   name and contact email, and your Supabase project's `url` and
   `publishable_key` (see [Connect the app](./supabase-setup.md#6-connect-the-app)).
3. In your copy, go to **Settings → Pages** and set **Source** to **GitHub
   Actions**. To use your own domain, add it under **Custom domain**.
4. Commit a change to `main`, or run **Publish the site** from the **Actions**
   tab.

The workflow downloads the release of the app named in the
`speech-recorder-version` file, checks your settings, and publishes the site.
It's at your custom domain, or `https://<owner>.github.io/<repository>/`.

To update the site, change the version in `speech-recorder-version` and commit.
If the [release notes](https://github.com/EveryVoiceTTS/SpeechRecorder/releases)
say the database changed, apply the release's migrations first:

```bash
supabase link --project-ref <ref>
supabase db push
```

## On your own server, with a container

The repository's `Dockerfile` builds the app and serves it with nginx, and
`compose.yaml` runs it on port 5173 with your `config/` folder mounted into it.
From a copy of the repository:

```bash
cp .env.example .env    # then set COMMUNITY_CONFIG to your config folder
source .env
mkdir -p "$COMMUNITY_CONFIG"
cp SpeechRecorderUI/public/config/community-config.example.yaml "$COMMUNITY_CONFIG/community-config.yaml"
# edit $COMMUNITY_CONFIG/community-config.yaml
podman compose up --build -d   # or: docker compose up --build -d
```

Changes to `community-config.yaml` take effect when the page is reloaded; there's
no need to rebuild.

The container serves plain HTTP, so put it behind a web server that adds HTTPS.
[Caddy](https://caddyserver.com) gets and renews the certificate itself; with
your domain pointing at the server, its whole configuration (a file named
`Caddyfile`) is:

```
record.example.org {
    reverse_proxy localhost:5173
}
```

## On another static host

Any host that serves files over HTTPS works: download
`speech-recorder-<version>.zip` from the
[releases](https://github.com/EveryVoiceTTS/SpeechRecorder/releases), upload its
`site/` folder, and add your `config/community-config.yaml` to it. Check the
file first with `node tools/check-config.cjs config/community-config.yaml` (from
the same zip).

The host must send every address it has no file for to `index.html` (or
`404.html`, which is a copy), so links such as `/review` open the app. If the
site isn't at the root of its domain, change `<base href="/">` in both files to
its path, such as `<base href="/recorder/">`.

---
sidebar_position: 5
title: Other hosting
---

# Other hosting

[Setting up a site](./supabase-setup.md) publishes the site on GitHub Pages,
which is free and has no server to look after. This page covers the other ways
to host it.

The app is a set of plain files, and each community's settings are a single
file, `config/community-config.yaml`, read when the page opens. So the same files
work for every community, and any service that serves files can host them.

Whichever way you host it, the site must use **HTTPS**: browsers only let a page
use the microphone over a secure connection.

Set up the Supabase project first, with the setup script (see
[Setting up by hand](./manual-setup.md#the-setup-script)) or by hand.

## On your own server, with a container

The repository's `Dockerfile` builds the app and serves it with nginx, and
`compose.yaml` runs it on port 5173 with your `config/` folder mounted into it.
From a copy of the repository:

```bash
mkdir -p config
cp SpeechRecorderUI/public/config/community-config.example.yaml config/community-config.yaml
# edit config/community-config.yaml, or let scripts/setup-site.sh fill in the Supabase details
podman compose up --build -d   # or: docker compose up --build -d
```

To keep the config folder somewhere else, copy `.env.example` to `.env` and set
`COMMUNITY_CONFIG`.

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

To update, pull the newer code, run `scripts/setup-site.sh` from the repository
to apply its database changes, then rebuild with `podman compose up --build -d`.

## On another static host

Any host that serves files over HTTPS works: download
`speech-recorder-<version>.zip` from the
[releases](https://github.com/EveryVoiceTTS/SpeechRecorder/releases), upload its
`site/` folder, and add your `config/community-config.yaml` to it. Check the
file first with `node tools/check-config.cjs config/community-config.yaml` (from
the same zip). The zip's `setup-site.sh` sets up the Supabase project.

The host must send every address it has no file for to `index.html` (or
`404.html`, which is a copy), so links such as `/review` open the app. If the
site isn't at the root of its domain, change `<base href="/">` in both files to
its path, such as `<base href="/recorder/">`.

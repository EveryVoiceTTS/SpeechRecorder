---
sidebar_position: 1
slug: /
title: Introduction
---

# SpeechRecorder

SpeechRecorder is a web application for collecting speech recordings for
language communities. [**Speakers**](./using/index.md#speaker) read prompts aloud and record them,
[**reviewers**](./using/index.md#reviewer) mark each clip as valid or invalid, and [**coordinators**](./using/index.md#coordinator)
manage prompts and users.

## Guides

**Setting up a community's site:**

- [Setting up Supabase](./supabase-setup.md): create and configure the Supabase
  project that holds accounts and the database, and connect the app to it.
- [Storage options](./storage.md): choose where recordings are saved:
  - [Supabase Storage](./storage.md#supabase-storage), in the same project (the
    simplest);
  - [S3-compatible storage](./storage.md#s3-compatible-storage) (AWS S3,
    Backblaze B2, Cloudflare R2, MinIO);
  - [WebDAV](./storage.md#webdav) (Nextcloud, ownCloud);
  - [Google Drive](./storage.md#google-drive), in a [**coordinator**](./using/index.md#coordinator)'s account.

**Using the app:** [Using SpeechRecorder](./using/index.md) explains the pages
for each role:

- [Recording](./using/recording.md), for [**speakers**](./using/index.md#speaker);
- [Reviewing](./using/reviewing.md), for [**reviewers**](./using/index.md#reviewer);
- [Managing prompts](./using/managing-prompts.md),
  [Exporting recordings](./using/exporting.md) and
  [People and activity](./using/people-and-activity.md), for [**coordinators**](./using/index.md#coordinator).

For running the app locally or in a container, see the repository's
[README](https://github.com/EveryVoiceTTS/SpeechRecorder#readme).

## How it fits together

| Part                | What it is                                                                                                                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SpeechRecorderUI/` | The Angular web app.                                                                                                                                                                                                                                                    |
| `supabase/`         | The database schema (as migrations) and two Edge Functions: `accounts`, which creates and manages accounts from invite links, and `storage`, the storage broker that saves recordings and writes exports. Supabase provides user accounts and the application database. |
| `StorageAdaptor/`   | A TypeScript package shared by the app and the storage broker: it reads and checks `community-config.yaml`, provides sign-in, and holds the S3, WebDAV and Google Drive code the broker uses.                                                                           |
| `docs/`             | This site.                                                                                                                                                                                                                                                              |

Each community's site has a `community-config.yaml` file: its name, recording
settings (such as the sample rate and skip reasons), and the Supabase project to
sign in with. It's public, so it never holds storage credentials: where recordings
go is set by the storage broker's secrets instead.
`SpeechRecorderUI/public/config/community-config.example.yaml` documents every
option.

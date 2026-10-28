---
sidebar_position: 1
slug: /
title: Introduction
---

# SpeechRecorder

SpeechRecorder is a web application for collecting speech recordings for
language communities. Speakers read prompts aloud and record them, reviewers
mark each clip as valid or invalid, and coordinators manage prompts and users.

The repository has three main parts:

| Folder | What it is |
| --- | --- |
| `SpeechRecorderUI/` | The Angular web app. |
| `StorageAdaptor/` | A TypeScript package that saves audio to a configured backend (S3, local, or memory) and provides the authentication providers. |
| `supabase/` | The database schema (as migrations) and Supabase CLI configuration. Supabase provides user accounts and the application database. |

Each community deployment is configured by a `community-config.yaml` file,
which chooses the storage backend and points the app at a Supabase project.
`SpeechRecorderUI/public/config/community-config.example.yaml` documents every
option.

## Guides

- [Setting up Supabase](./supabase-setup.md): create and configure a new
  Supabase project for a deployment.

For running the app locally or in a container, see the repository's
[README](https://github.com/EveryVoiceTTS/SpeechRecorder#readme).

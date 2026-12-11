---
sidebar_position: 1
slug: /
title: Introduction
---

# EveryVoice SpeechRecorder

The EveryVoice SpeechRecorder is a web application for recording parallel text
and audio. It was designed so that language communities using the
[EveryVoice Text-to-Speech Toolkit](https://everyvoice.ca) could record data
easily, but it can be used for any project that needs parallel text and speech.

The basic premise is that a site's [**coordinators**](./using/index.md#coordinator)
upload prompts (text to be recorded), and [**speakers**](./using/index.md#speaker)
read these prompts aloud and record them. Then
[**reviewers**](./using/index.md#reviewer) mark each clip as valid or invalid,
and the reviewed recordings can be exported. You can read about some of our
motivation for a tool like this in Section 3.3 of
[our paper](https://www.sciencedirect.com/science/article/pii/S0885230824001062).

## Alternatives

There are many fantastic free tools that informed and inspired this work. One
of them may suit your project better.

- **[BAS SpeechRecorder](https://www.bas.uni-muenchen.de/Bas/software/speechrecorder/)**,
  from the Bavarian Archive for Speech Signals at LMU Munich. A desktop
  application for Windows, macOS and Linux, still actively maintained. It runs
  XML recording scripts, with separate screens for the speaker and the
  experimenter, and prompts can be text in most writing systems, images, audio
  or video.
  - _Good for:_ carefully controlled recording sessions in one place, such as a
    studio or a quiet room, where someone runs the session, since the software must
    be installed and configured on each computer that uses it. It is possible to store
    audio to the cloud but requires some configuration.
  - _Less suited to:_ speakers recording from their own homes. Everyone records
    on a computer with the software installed, and you collect and review the
    files yourself. XML prompt files must be managed separately and some namespace collisions
    could occur as a result. Some projects (e.g. https://aclanthology.org/2023.computel-1.9.pdf)
    install the software on a laptop and ship it to a speaker as a workaround.
- **[CSTR SpeechRecorder](https://www.cstr.ed.ac.uk/research/projects/speechrecorder/)**,
  from the Centre for Speech Technology Research at the University of Edinburgh.
  A simple, free (BSD-licensed) Mac application for recording speech databases:
  you step through a script, record several takes of each sentence, and export
  the best take of each.
  - _Good for:_ one speaker recording a text-to-speech voice on a Mac.
  - _Limitations:_ It runs only on macOS, the downloads are
    for older versions of macOS, and it has no way to work with several speakers
    or reviewers.
- **[Common Voice](https://commonvoice.mozilla.org/)**, Mozilla's crowd-sourced
  speech dataset collection tool. Anyone can record sentences or validate other people's
  recordings in their web browser. Adding a language means translating the site
  and collecting sentences that are free to use. The main Common Voice dataset
  is released openly (CC0) for anyone to use but Mozilla's newer
  [Data Collective](https://mozilladatacollective.com/) lets communities set
  their own licence and access terms for data they share there.
  - _Good for:_ large datasets with many speakers, especially for speech
    recognition, where variety of voices matters more than recording quality.
    Mozilla hosts it, so there's nothing for you to run. The site can be translated so
    that the interface is not in English. It is open-source.
  - _Less suited to:_ projects that want the recordings themselves to stay
    with the community. Even when access is restricted, the data is held and
    distributed through Mozilla's platforms. The software is open source and can
    be run privately (we did so for earlier projects), but it's a large system
    to set up and maintain, and can be expensive to run.
- **EveryVoice SpeechRecorder**, this tool. A web application your community
  runs for itself, on a free or inexpensive [Supabase](./supabase-setup.md)
  project.
  - _Good for:_ a known group of speakers recording from wherever they are, with
    reviewers checking each clip, and recordings kept in
    [storage the community chooses](./storage.md). Everything managed in the same place.
  - _Less suited to:_ open crowd-sourcing for recordings: people need an invitation from
    a coordinator to take part. Unlike the other tools mentioned above, it requires that you host the site
    yourself, so having a web administrator comfortable with managing websites is a requirement.
    It is also new, and [under construction](https://github.com/EveryVoiceTTS/SpeechRecorder#readme).

## A note about this approach to recording

This approach to recording audio is centred on the goals of technology
development. That may be appropriate when you and the other people involved in
the project want recordings specifically to meet those goals. However, reading
prompts aloud is not a natural way to interact around language, and in some
cases it may not be appropriate. Steven Bird's Interspeech 2026 keynote
addresses how efficiency-focused data "collection" can be jarring and
inappropriate; see in particular
[10:19 to 16:40](https://www.youtube.com/watch?v=I7jwxik3KhA&t=619s).

In the recording efforts we have conducted through the [Speech Generation for
Indigenous Language Education](https://www.sciencedirect.com/science/article/pii/S0885230824001062) project connected to EveryVoice, some recordings
were made through this style of prompted, read speech, and others were recorded
in conversation, because speakers proposed it as an alternative way to engage around
language recordings. As the person setting up your project, please leave efficiency aside
for a moment and consider whether this site, or any similar prompt-based
recording tool, is actually the most appropriate way to create your recordings.

Another approach is to record first, for example in conversation or
storytelling, and transcribe the recordings afterwards. For that we recommend
[ELAN](https://archive.mpi.nl/tla/elan).

## Guides

**Setting up a community's site:**

- [Setting up a site](./supabase-setup.md): copy the starter template, run the
  setup script, and publish the site on GitHub Pages. Start here.
- [Storage options](./storage.md): choose where recordings are saved:
  - [Supabase Storage](./storage.md#supabase-storage), in the same project (the
    simplest);
  - [S3-compatible storage](./storage.md#s3-compatible-storage) (AWS S3,
    Backblaze B2, Cloudflare R2, MinIO);
  - [WebDAV](./storage.md#webdav) (Nextcloud, ownCloud);
  - [Google Drive](./storage.md#google-drive), in a [**coordinator**](./using/index.md#coordinator)'s account.
- [Other hosting](./hosting.md): run the site on your own server, or another
  host.
- [Setting up by hand](./manual-setup.md): each step the setup script takes, and
  how to do it yourself.

**Using the app:** [Using the EveryVoice SpeechRecorder](./using/index.md) explains the pages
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
settings (such as the sample rate and default reasons a speaker can skip a recording), and the Supabase project to sign in with. It's public so it never holds credentials for where the audio is kept. Configuring your storage solutions is instead set with Supabase secrets for the `storage` Supabase Edge Function described above.
`SpeechRecorderUI/public/config/community-config.example.yaml` documents every
option.

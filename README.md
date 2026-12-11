# EveryVoice SpeechRecorder

This is the location of the EveryVoice SpeechRecorder Web Application.

The EveryVoice SpeechRecorder is a web application for recording text and audio
together, so that language communities can build their own speech datasets. It
was designed for communities using the
[EveryVoice Text-to-Speech Toolkit](https://everyvoice.ca), but it works for any
project that needs recordings of prompted speech.

- **Coordinators** upload prompts (the text to be recorded) and manage who can
  take part.
- **Speakers** read the prompts aloud and record them in their web browser,
  with nothing to install.
- **Reviewers** listen to each recording and mark it valid or invalid,
  correcting the text where the speaker read something different.
- Coordinators **export** the reviewed recordings in EveryVoice's format.

Each community runs its own site, with its own accounts and its own storage
(Supabase Storage, Amazon S3 or another S3-compatible service, WebDAV, or
Google Drive), so the recordings stay under the community's control.

## Documentation

The documentation is at
**[speech-recorder.everyvoice.ca](https://speech-recorder.everyvoice.ca)**:

- [Introduction](https://speech-recorder.everyvoice.ca/): what the app is for,
  and other tools that may suit your project better.
- [Setting up a site](https://speech-recorder.everyvoice.ca/supabase-setup):
  creating a site for your community from the
  [speech-recorder-starter](https://github.com/EveryVoiceTTS/speech-recorder-starter)
  template, with a setup script, and what it costs to run.
- [Storage options](https://speech-recorder.everyvoice.ca/storage): where the
  recordings are kept, and how to set each option up.
- [Other hosting](https://speech-recorder.everyvoice.ca/hosting) and
  [Setting up by hand](https://speech-recorder.everyvoice.ca/manual-setup): for
  running the site on your own server, or setting it up step by step.
- [Using the EveryVoice SpeechRecorder](https://speech-recorder.everyvoice.ca/using):
  guides to recording, reviewing, managing prompts, exporting, and people and
  activity.

The documentation's source is in [docs](./docs/). To read it on your own
computer:

```bash
npm install --prefix docs/
npm start --prefix docs
```

## What's in this repository

| Folder                                              | What it holds                                                                                              |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [SpeechRecorderUI](./SpeechRecorderUI/)             | The web application (Angular).                                                                             |
| [StorageAdaptor](./StorageAdaptor/)                 | The library that reads and writes recordings in each kind of storage, and checks the site's configuration. |
| [supabase](./supabase/)                             | The database schema (migrations), its tests, and the storage broker (an Edge Function).                    |
| [docs](./docs/)                                     | The documentation site (Docusaurus).                                                                       |
| [internal_documentation](./internal_documentation/) | The product requirements, architecture decisions, and a status log of what's built.                        |

## Development getting started

To work on the app itself:

1. First copy the example community configuration file, and customize it as
   required.

   ```bash
   cp SpeechRecorderUI/public/config/community-config.example.yaml SpeechRecorderUI/public/config/community-config.yaml
   ```

The file `community-config.example.yaml` is documented and contains multiple
configuration options.

2. Install the projects dependencies. The first command, at the repository root,
   also installs the git hooks: staged files are formatted with Prettier, and
   commit messages must follow
   [Conventional Commits](https://www.conventionalcommits.org) (for example
   `feat(review): add correct-text dialog`), checked by commitlint.

   ```bash
   npm install
   npm install --prefix StorageAdaptor/
   npm install --prefix SpeechRecorderUI/
   ```

3. Start the Angular UI interface

   ```bash
   npm start --prefix SpeechRecorderUI
   ```

4. (optional) If actively working on StorageAdaptor code start its build
   process in watch mode

   ```bash
   npm run build:watch --prefix StorageAdaptor
   ```

## Container deployments

To host a site, build the app into a container. Set up its Supabase project
first: `scripts/setup-site.sh --config config/community-config.yaml` does it and
checks it (see
[Setting up by hand](https://speech-recorder.everyvoice.ca/manual-setup)).

1. Copy the example community configuration into a `config/` folder at the
   repository root, and fill it in.

   ```bash
   mkdir -p config
   cp SpeechRecorderUI/public/config/community-config.example.yaml config/community-config.yaml
   ```

   To keep the config somewhere else, copy `.env.example` to `.env` and set
   `COMMUNITY_CONFIG` to that folder. Nothing else needs a `.env` file.

2. Build and start the container

   ```bash
   podman compose up --build -d
   ```

## AI usage statement

This project was designed and developed in summer 2026 when AI coding agents were becoming significantly more powerful than previous years. This project experimented with agentic coding, but all designs were human created. The initial parts of this project and the storage adaptor architecture were developed by-hand. Hand-created architecture decision records and product requirements documents are available in the internal_documentation folder, along with a Claude maintained status.md file.

The site itself does not use AI.

## Acknowledgements

SpeechRecorder was inspired by, and is grateful to:

- an earlier speech recorder by Heritage Lab (Copyright 2026 Heritage Lab);
- [Common Voice](https://commonvoice.mozilla.org/), Mozilla's crowd-sourced speech
  dataset project;
- [SpeechRecorder](https://www.cstr.ed.ac.uk/research/projects/speechrecorder/) from
  CSTR, the Centre for Speech Technology Research at the University of Edinburgh;
- [SpeechRecorder](https://www.bas.uni-muenchen.de/Bas/software/speechrecorder/) from
  BAS, the Bavarian Archive for Speech Signals at LMU Munich.

## Licence

MIT. Copyright (c) 2026 National Research Council Canada. See [LICENSE](./LICENSE).

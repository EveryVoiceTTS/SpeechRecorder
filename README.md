# SpeechRecorder

This is the location of the NRC/HeritageLab SpeechRecorder Web Application. For
copies of our product requirements documentation and architecture decision
record, please visit the [internal_documentation folder](./internal_documentation/).

For the SpeechRecorderUI front end code base, visit
[SpeechRecorderUI](./SpeechRecorderUI/), and for code related to the
StorageAdaptor, visit [StorageAdaptor](./StorageAdaptor/).

Setup guides (such as creating a Supabase project for a deployment) live in the
Docusaurus site in [docs](./docs/). To view it locally:

```bash
npm install --prefix docs/
npm start --prefix docs
```

## Development getting started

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

4. (optional) If actively working on StorageAdaptor code start it's build
   process in watch mode

   ```bash
   npm run build:watch --prefix StorageAdaptor
   ```

## Container deployments

1. First copy the .env.example file and customize it as required.

   ```bash
   cp .env.example .env
   ```

2. Prepare the `COMMUNITY_CONFIG` directory and configure
   `$COMMUNITY_CONFIG/community-config.yaml` as required.

   ```bash
   source .env
   mkdir -p $COMMUNITY_CONFIG
   cp SpeechRecorderUI/public/config/community-config.example.yaml $COMMUNITY_CONFIG/community-config.yaml
   ```

3. Build and start the container

   ```bash
   podman compose up --build -d
   ```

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

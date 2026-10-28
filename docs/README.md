# SpeechRecorder documentation

The SpeechRecorder docs site, built with [Docusaurus](https://docusaurus.io/).
Pages live in `docs/`; the sidebar is generated from that folder, ordered by
each page's `sidebar_position`.

```bash
npm install
npm start          # local dev server with live reload
npm run build      # static site in build/
npm run typecheck
```

Hosting isn't set up yet, so `docusaurus.config.ts` still has a placeholder `url`.

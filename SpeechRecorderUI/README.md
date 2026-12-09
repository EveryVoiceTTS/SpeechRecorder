# SpeechRecorderUi

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.0.6.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running browser tests

The browser tests use [Playwright](https://playwright.dev/). Install its Chromium once:

```bash
npx playwright install chromium
```

`npm run e2e` runs the tests in `e2e/` on your machine. They start the app with no sign-in,
recordings kept in memory and the mock prompts (`e2e/community-config.e2e.yaml`), and use
Chromium's fake microphone. GitHub Actions runs them on every push.

`npm run e2e:supabase` runs the tests in `e2e-supabase/`: a coordinator uploads prompts, a
speaker records them, a reviewer checks a clip and a coordinator exports it, against a local
Supabase and the storage broker. They need Docker, so they only run in GitHub Actions
(`.github/workflows/supabase-tests.yml`), together with the database tests in
`supabase/tests/database/`: after a push to `main` that changes what they test, or by hand on
any branch before merging, with "Run workflow" in the Actions tab or
`gh workflow run supabase-tests.yml --ref <branch>`.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

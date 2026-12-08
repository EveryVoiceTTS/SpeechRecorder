// Writes third-party-notices.txt into the built app, so it's served alongside it
// (e.g. https://your-instance/third-party-notices.txt).
//
// Production and QAT builds already write 3rdpartylicenses.txt (Angular's
// `extractLicenses`), but next to the served `browser/` folder rather than in
// it, and only with each package's main license file. This copies it into
// `browser/` and adds the license files it misses, such as the SIL Open Font
// License that covers the BC Sans and Atkinson Hyperlegible Next font files.
//
// Runs automatically after `npm run build` (the "postbuild" script).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = join(appRoot, 'dist', 'speech-recorder-ui');
const generatedNotices = join(outputRoot, '3rdpartylicenses.txt');
const servedNotices = join(outputRoot, 'browser', 'third-party-notices.txt');

/** License files that Angular's license extraction doesn't pick up. */
const EXTRA_LICENSES = [
  {
    packageName: '@bcgov/bc-sans',
    file: 'LICENSE_OFL.txt',
    covers: 'The BC Sans font files (used for prompt text)',
  },
  {
    packageName: '@fontsource-variable/atkinson-hyperlegible-next',
    file: 'LICENSE',
    covers: 'The Atkinson Hyperlegible Next font files (used for all other text)',
  },
  {
    packageName: 'material-icons',
    file: 'LICENSE',
    covers: 'The Material Icons font files (self-hosted since 2026-12-08)',
  },
  {
    packageName: 'echarts',
    file: 'NOTICE',
    covers:
      'Apache ECharts (charts on the usage pages); its Apache License 2.0 asks for this NOTICE',
  },
  {
    packageName: 'echarts',
    file: 'licenses/LICENSE-d3',
    covers: 'Code in Apache ECharts adapted from d3',
  },
];

if (!existsSync(generatedNotices)) {
  // Development builds turn license extraction off.
  console.log('No 3rdpartylicenses.txt in this build; skipping third-party notices.');
  process.exit(0);
}

const extras = EXTRA_LICENSES.map(({ packageName, file, covers }) => {
  const text = readFileSync(join(appRoot, 'node_modules', packageName, file), 'utf8');
  return [
    '-'.repeat(80),
    `Package: ${packageName}`,
    `Covers: ${covers}`,
    `License file: ${file}`,
    '',
    text.trim(),
    '',
  ].join('\n');
});

writeFileSync(
  servedNotices,
  [
    'Third-party software and fonts used by this application, and their licenses.',
    '',
    readFileSync(generatedNotices, 'utf8').trim(),
    '',
    ...extras,
  ].join('\n'),
);
console.log(`Wrote ${servedNotices}`);

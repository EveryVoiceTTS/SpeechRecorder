// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-11.
//
// Checks a community-config.yaml with the same rules the app uses when it
// starts, so a mistake is caught before a site is published. The release
// bundles this into tools/check-config.cjs (see scripts/package-release.sh),
// which needs only Node:
//
//   node tools/check-config.cjs config/community-config.yaml
//
// Exits with 1 and lists the problems if the file isn't valid.

import { readFileSync } from "node:fs";

import { parseCommunityConfig } from "../StorageAdaptor/src/config";

const path = process.argv[2];
if (!path) {
  console.error("Usage: node check-config.cjs <path to community-config.yaml>");
  process.exit(2);
}

const result = parseCommunityConfig(readFileSync(path, "utf8"));

result.match(
  (config) => {
    // A published site must have sign-in: without it, recordings are only kept
    // in the browser's memory, and production builds refuse to start.
    if (config.authentication.type === "none") {
      fail([
        "authentication: a published site needs Supabase sign-in, not 'none'",
      ]);
    }
    console.log(`✓ ${path} is valid (${config.community.name})`);
  },
  (error) => {
    fail(
      error.source === "yaml"
        ? [`not valid YAML: ${error.message}`]
        : error.errors.map((e) => `${e.field}: ${e.message}`),
    );
  },
);

function fail(problems: string[]): never {
  console.error(`✗ ${path} has problems:`);
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  process.exit(1);
}

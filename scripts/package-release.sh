#!/usr/bin/env bash
# AI-assisted: Code generated with help from Claude Code
# (model: Claude Opus 5.5) on 2026-12-11.
#
# Packages a release: the built app, plus what a community needs to set up
# its Supabase project, in one zip that the speech-recorder-starter repo
# downloads. Run by .github/workflows/release.yml, from the repository root,
# after the app is built:
#
#   scripts/package-release.sh v0.1.0
#
# Writes speech-recorder-<version>.zip:
#
#   speech-recorder-<version>/
#     VERSION
#     community-config.example.yaml
#     site/              the built app (index.html, and 404.html for GitHub Pages)
#     supabase/          config.toml, migrations/ and functions/
#     StorageAdaptor/src the storage function imports these files
#     setup-site.sh      sets up and checks the Supabase project (--help)
#     tools/check-config.cjs
#                        checks a community-config.yaml (node tools/check-config.cjs <file>)

set -euo pipefail

version="${1:?Usage: scripts/package-release.sh <version, e.g. v0.1.0>}"
name="speech-recorder-${version}"
built="SpeechRecorderUI/dist/speech-recorder-ui/browser"
out="release/${name}"

if [[ ! -f "${built}/index.html" ]]; then
  echo "No built app in ${built}: run 'npm run build' in SpeechRecorderUI first." >&2
  exit 1
fi

rm -rf release
mkdir -p "${out}"

echo "${version}" > "${out}/VERSION"
cp SpeechRecorderUI/public/config/community-config.example.yaml "${out}/"

# The app. Each site adds its own config/ folder; leave out any local one.
cp -R "${built}" "${out}/site"
rm -f "${out}/site/config/community-config.yaml"
# GitHub Pages serves 404.html for any address it has no file for, so a copy of
# index.html lets the app open on links like /review.
cp "${out}/site/index.html" "${out}/site/404.html"

# The Supabase project's schema and functions, without the database tests.
mkdir -p "${out}/supabase"
cp supabase/config.toml "${out}/supabase/"
cp -R supabase/migrations supabase/functions "${out}/supabase/"

# The storage function imports these, by relative path.
mkdir -p "${out}/StorageAdaptor"
cp -R StorageAdaptor/src "${out}/StorageAdaptor/src"
find "${out}/StorageAdaptor/src" -name '*.test.ts' -delete

# Sets up and checks a site's Supabase project, from this folder.
cp scripts/setup-site.sh "${out}/setup-site.sh"

# The config checker, bundled into one file that needs only Node.
NODE_PATH=StorageAdaptor/node_modules SpeechRecorderUI/node_modules/.bin/esbuild \
  scripts/check-config.ts --bundle --platform=node --format=cjs --target=node20 \
  --log-level=warning --outfile="${out}/tools/check-config.cjs"
node "${out}/tools/check-config.cjs" "${out}/community-config.example.yaml" >/dev/null

(cd release && zip -qr "${name}.zip" "${name}")
echo "Wrote release/${name}.zip"

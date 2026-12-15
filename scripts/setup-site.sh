#!/usr/bin/env bash
# AI-assisted: Code generated with help from Claude Code
# (model: Claude Opus 5.5) on 2026-12-11.
#
# Sets up (or updates) the Supabase project behind an EveryVoice SpeechRecorder
# site, then checks every part of it and prints a report. Run it from the folder
# that holds `supabase/`: a copy of this repository, or a release's folder.
#
#   scripts/setup-site.sh            set up or update, then print the report
#   scripts/setup-site.sh --check    only print the report; changes nothing
#
# Options:
#   --project-ref <ref>   the Supabase project (default: the linked one, or asks)
#   --config <file>       the site's community-config.yaml
#                         (default: config/community-config.yaml)
#   --site <url>          the published site, to check it serves this config
#
# Needs the Supabase CLI v3 or v2.122.0+ (logged in with `supabase login`), Node,
# curl and openssl. Safe to run again: each step only does what's still missing. It
# never prints a secret.
#
# Optional environment variables:
#   SUPABASE_DB_PASSWORD    the database password, so `supabase link` doesn't ask
#   SUPABASE_ACCESS_TOKEN   a personal access token (supabase.com/dashboard/account/tokens),
#                           so the script can turn off self sign-up itself
#   COORDINATOR_EMAIL, COORDINATOR_PASSWORD
#                           a coordinator's sign-in, so the report can check that
#                           the storage broker reaches the storage

set -uo pipefail

# ---------------------------------------------------------------- options --

check_only=false
project_ref=""
config_file="config/community-config.yaml"
site_url=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check) check_only=true ;;
    --project-ref) project_ref="$2"; shift ;;
    --config) config_file="$2"; shift ;;
    --site) site_url="${2%/}"; shift ;;
    -h | --help) sed -n '2,32p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)" >&2; exit 2 ;;
  esac
  shift
done

if [[ ! -d supabase/migrations ]]; then
  echo "Run this from the folder that holds supabase/ (this repository, or a release's folder)." >&2
  exit 2
fi

# ---------------------------------------------------------------- helpers --

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
ask() { # ask <prompt> <default> -> the answer
  local answer
  read -r -p "$1${2:+ [$2]}: " answer
  echo "${answer:-$2}"
}
ask_secret() {
  local answer
  read -r -s -p "$1: " answer
  echo >&2
  echo "$answer"
}
confirm() { # confirm <prompt>, default yes
  local answer
  read -r -p "$1 [Y/n] " answer
  [[ -z "$answer" || "$answer" =~ ^[Yy] ]]
}

# A private temporary folder, for files holding secrets; removed on exit.
tmp="$(mktemp -d)"
chmod 700 "$tmp"
trap 'rm -rf "$tmp"' EXIT

# Reads JSON on stdin (ignoring any CLI messages around it) and prints the
# result of a JavaScript expression over it, `d`. For example:
#   supabase functions list --project-ref "$project_ref" -o json | json 'd.map(f => f.name).join(" ")'
json() {
  node -e '
    let s = "";
    process.stdin.on("data", (c) => (s += c)).on("end", () => {
      const start = s.search(/[[{]/);
      const end = Math.max(s.lastIndexOf("]"), s.lastIndexOf("}"));
      let out;
      try {
        const d = JSON.parse(s.slice(start, end + 1));
        out = eval(process.argv[1]);
      } catch {
        console.error("Couldn\u0027t read the Supabase CLI\u0027s answer:\n" + s.trim());
        process.exit(1);
      }
      if (out !== undefined && out !== null) console.log(out);
    });' "$1"
}

# Runs SQL on the linked project and prints the rows' first column, one per line.
# Fails (nonzero) if the query or its answer can't be read. `--agent no` because the
# CLI answers in a different format when it thinks an AI agent is running it.
# `--yes` because Supabase CLI v3 asks before running SQL on a hosted project, and
# can't ask while it answers in JSON: it refuses instead. The CLI's own messages
# go to $tmp/cli-error.txt, for require_database to show.
sql() {
  supabase db query --linked --project-ref "$project_ref" --agent no --yes -o json "$1" 2>"$tmp/cli-error.txt" |
    json 'd.map((r) => Object.values(r)[0]).join("\n")' 2>/dev/null
}

# Stops the script if the project's database can't be read, rather than carrying
# on as if every answer were empty.
require_database() {
  if [[ "$(sql "select 1")" != 1 ]]; then
    echo "Couldn't read the project's database. The Supabase CLI said:" >&2
    sed 's/^/  /' "$tmp/cli-error.txt" >&2
    echo "Check the project ref ($project_ref), that 'supabase login' is for an account that" >&2
    echo "can manage it, and that the Supabase CLI is up to date (supabase --version)." >&2
    exit 1
  fi
}

# Runs SQL from a private file, for SQL that holds a secret.
sql_secret() {
  printf '%s\n' "$1" > "$tmp/query.sql"
  supabase db query --linked --project-ref "$project_ref" --agent no --yes -f "$tmp/query.sql" > /dev/null 2>&1
  local status=$?
  rm -f "$tmp/query.sql"
  return $status
}

# Sets function secrets from NAME=value lines, through a private file.
set_secrets() {
  printf '%s\n' "$@" > "$tmp/secrets.env"
  supabase secrets set --project-ref "$project_ref" --yes --env-file "$tmp/secrets.env" > /dev/null
  local status=$?
  rm -f "$tmp/secrets.env"
  return $status
}

sha256() { printf '%s' "$1" | openssl dgst -sha256 | awk '{print $NF}'; }

# Function secrets: names, and the SHA-256 of each value (never the value).
secret_names() { supabase secrets list --project-ref "$project_ref" -o json 2>/dev/null | json 'd.map((s) => s.name).join(" ")'; }
secret_digest() {
  supabase secrets list --project-ref "$project_ref" -o json 2>/dev/null | json "(d.find((s) => s.name === '$1') || {}).value"
}
has_secret() { [[ " $(secret_names) " == *" $1 "* ]]; }

# The project's API keys. Only ever kept in variables, never printed.
api_key() { # api_key publishable|secret; older projects only have the legacy anon and service_role keys
  local legacy=anon
  [[ "$1" == secret ]] && legacy=service_role
  local reveal=()
  [[ "$1" == secret ]] && reveal=(--reveal) # otherwise the CLI masks it
  supabase projects api-keys --project-ref "$project_ref" "${reveal[@]+"${reveal[@]}"}" -o json 2>/dev/null |
    json "(d.find((k) => k.type === '$1') || d.find((k) => k.name === '$legacy') || {}).api_key"
}

# Which STORAGE_BACKEND is set, worked out from its digest.
storage_backend() {
  local digest
  digest="$(secret_digest STORAGE_BACKEND)"
  if [[ -z "$digest" ]]; then
    echo supabase # the broker's default
    return
  fi
  for kind in supabase s3 webdav drive; do
    [[ "$(sha256 "$kind")" == "$digest" ]] && echo "$kind" && return
  done
  echo unknown
}

# The secrets each kind of storage needs (see supabase/functions/storage/backends/).
required_storage_secrets() {
  case "$1" in
    supabase) echo "STORAGE_BUCKET STORAGE_PREFIX" ;;
    s3) echo "STORAGE_BUCKET STORAGE_PREFIX S3_REGION S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY" ;;
    webdav) echo "STORAGE_PREFIX WEBDAV_URL WEBDAV_USERNAME WEBDAV_PASSWORD" ;;
    drive) echo "STORAGE_PREFIX GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET" ;;
  esac
}

signup_disabled() { # prints true, false, or nothing if it couldn't tell
  curl -fsS "https://${project_ref}.supabase.co/auth/v1/settings" -H "apikey: $publishable_key" 2>/dev/null |
    json 'd.disable_signup'
}

# The community-config.yaml checker: from a release (tools/), or built from
# this repository's source.
checker=""
find_checker() {
  if [[ -f tools/check-config.cjs ]]; then
    checker="tools/check-config.cjs"
  elif [[ -x SpeechRecorderUI/node_modules/.bin/esbuild && -d StorageAdaptor/node_modules ]]; then
    NODE_PATH=StorageAdaptor/node_modules SpeechRecorderUI/node_modules/.bin/esbuild \
      scripts/check-config.ts --bundle --platform=node --format=cjs --log-level=error \
      --outfile="$tmp/check-config.cjs" && checker="$tmp/check-config.cjs"
  fi
}

example_config() {
  for f in community-config.example.yaml SpeechRecorderUI/public/config/community-config.example.yaml; do
    [[ -f "$f" ]] && echo "$f" && return
  done
}

# -------------------------------------------------------------- preflight --

for tool in supabase node curl openssl; do
  if ! command -v "$tool" > /dev/null; then
    echo "This needs $tool. See https://speech-recorder.everyvoice.ca/supabase-setup" >&2
    exit 2
  fi
done

# The Supabase CLI versions this script works with: v2 from 2.122.0 (the oldest
# tested), and v3. v4 is expected to drop `--linked` and `--project-ref`, which this
# script uses.
# TODO: move to `--remote=<ref>` (v3's replacement) before v4 comes out.
cli_version="$(supabase --version 2> /dev/null | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1)"
IFS=. read -r cli_major cli_minor _ <<< "${cli_version:-0.0.0}"
if [[ "$cli_major" == 2 && "$cli_minor" -ge 122 ]] || [[ "$cli_major" == 3 ]]; then
  : # supported
else
  echo "This needs Supabase CLI v3 (or v2.122.0 or newer), but you have ${cli_version:-an unknown version}." >&2
  echo "See https://supabase.com/docs/guides/cli/getting-started to install v3." >&2
  exit 2
fi

if ! supabase projects list > /dev/null 2>&1; then
  echo "The Supabase CLI isn't logged in: run 'supabase login' first." >&2
  exit 2
fi

if [[ -z "$project_ref" && -f supabase/.temp/project-ref ]]; then
  project_ref="$(cat supabase/.temp/project-ref)"
fi
if [[ -z "$project_ref" ]]; then
  $check_only && { echo "No linked project: give --project-ref." >&2; exit 2; }
  echo "Your project ref is the 20-letter id in the dashboard's address:"
  echo "  supabase.com/dashboard/project/<ref>"
  project_ref="$(ask "Project ref" "")"
fi
project_url="https://${project_ref}.supabase.co"

# ------------------------------------------------------------------ setup --

if ! $check_only; then
  bold "Setting up ${project_url}"

  step "1. Link the project"
  if [[ "$(cat supabase/.temp/project-ref 2> /dev/null)" == "$project_ref" ]]; then
    echo "Already linked."
  else
    supabase link --project-ref "$project_ref" || exit 1
  fi
  require_database

  step "2. Apply the database schema"
  supabase db push --linked --yes || exit 1

  step "3. Deploy the functions"
  supabase functions deploy accounts --project-ref "$project_ref" --use-api --yes || exit 1
  supabase functions deploy storage --project-ref "$project_ref" --use-api --yes || exit 1

  step "4. Storage"
  if has_secret STORAGE_PREFIX && confirm "Storage is already set up ($(storage_backend)). Keep it?"; then
    echo "Kept."
  else
    echo "Where should recordings be saved? See https://speech-recorder.everyvoice.ca/storage"
    echo "  supabase - Supabase Storage in this project (simplest)"
    echo "  s3, webdav or drive - set up by hand, following that page"
    kind="$(ask "Storage" supabase)"
    if [[ "$kind" == supabase ]]; then
      bucket="$(ask "Bucket name" recordings)"
      prefix="$(ask "Folder for this community's recordings" my-community)"
      sql "insert into storage.buckets (id, name, public) values ('${bucket//\'/}', '${bucket//\'/}', false) on conflict (id) do nothing" > /dev/null
      set_secrets "STORAGE_BACKEND=supabase" "STORAGE_BUCKET=$bucket" "STORAGE_PREFIX=$prefix" || exit 1
      echo "Recordings will be saved in the private bucket '$bucket', under $prefix/."
    else
      echo "Set the $kind secrets as https://speech-recorder.everyvoice.ca/storage describes,"
      echo "then run this again: the report below shows what's still missing."
    fi
  fi

  step "5. Daily snapshot"
  vault_matches="$(sql "select encode(sha256(decrypted_secret::bytea), 'hex') from vault.decrypted_secrets where name = 'snapshot_secret'")" || exit 1
  if has_secret SNAPSHOT_SECRET && [[ -n "$vault_matches" && "$vault_matches" == "$(secret_digest SNAPSHOT_SECRET)" ]]; then
    echo "Already set up."
  else
    secret="$(openssl rand -hex 32)"
    set_secrets "SNAPSHOT_SECRET=$secret" || exit 1
    sql_secret "
      do \$\$
      declare
        entries text[][] := array[array['project_url', '${project_url}'], array['snapshot_secret', '${secret}']];
        entry text[];
      begin
        foreach entry slice 1 in array entries loop
          if exists (select 1 from vault.secrets where name = entry[1]) then
            perform vault.update_secret((select id from vault.secrets where name = entry[1]), entry[2]);
          else
            perform vault.create_secret(entry[2], entry[1]);
          end if;
        end loop;
      end
      \$\$;" || { echo "Couldn't save the snapshot secret in Vault." >&2; exit 1; }
    unset secret
    echo "Made a new secret, and saved it for the broker and the daily job."
  fi

  publishable_key="$(api_key publishable)"

  step "6. Turn off self sign-up"
  if [[ "$(signup_disabled)" == true ]]; then
    echo "Already off."
  elif [[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
    curl -fsS -X PATCH "https://api.supabase.com/v1/projects/${project_ref}/config/auth" \
      -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" -H "Content-Type: application/json" \
      -d '{"disable_signup": true}' > /dev/null && echo "Turned off."
  else
    echo "In the dashboard, go to Authentication → Sign In / Providers and turn off"
    echo "'Allow new users to sign up':"
    echo "  https://supabase.com/dashboard/project/${project_ref}/auth/providers"
    read -r -p "Press Enter once it's off. "
  fi

  step "7. The first coordinator"
  existing=0
  coordinators="$(sql "select count(*) from public.profile where 'coordinator' = any(roles) and status = 'active'")" || exit 1
  if [[ "${coordinators:-0}" -gt 0 ]]; then
    echo "There's already a coordinator."
  else
    email="$(ask "Their email address (they sign in with it)" "")"
    existing="$(sql "select count(*) from auth.users where lower(email) = lower('${email//\'/}')")" || exit 1
  fi
  if [[ "${coordinators:-0}" -eq 0 && "$existing" -gt 0 ]]; then
    sql "update public.profile set roles = array['speaker', 'reviewer', 'coordinator', 'operator'] where username = lower('${email//\'/}') returning username" > /dev/null || exit 1
    echo "$email already has an account: gave it every role (speaker, reviewer, coordinator, operator)."
  elif [[ "${coordinators:-0}" -eq 0 ]]; then
    password="$(ask_secret "Their password (at least 8 characters)")"
    secret_key="$(api_key secret)"
    body="$(EMAIL="$email" PASSWORD="$password" node -e \
      'console.log(JSON.stringify({ email: process.env.EMAIL, password: process.env.PASSWORD, email_confirm: true }))')"
    if curl -fsS -X POST "${project_url}/auth/v1/admin/users" \
      -H "apikey: $secret_key" -H "Authorization: Bearer $secret_key" \
      -H "Content-Type: application/json" -d "$body" > /dev/null; then
      sql "update public.profile set roles = array['speaker', 'reviewer', 'coordinator', 'operator'] where username = lower('${email//\'/}') returning username" > /dev/null
      echo "Made an account for $email, with every role (speaker, reviewer, coordinator, operator)."
      COORDINATOR_EMAIL="$email"
      COORDINATOR_PASSWORD="$password"
    else
      echo "Couldn't create the account (is the password long enough, or the email already used?)." >&2
    fi
    unset secret_key body password
  fi

  step "8. The site's settings"
  if [[ ! -f "$config_file" ]]; then
    example="$(example_config)"
    mkdir -p "$(dirname "$config_file")"
    cp "$example" "$config_file"
    echo "Made $config_file from the example."
  fi
  if grep -Eq '<project-ref>|sb_publishable_<key>' "$config_file"; then
    sed -i.bak -E \
      -e "s#https://<project-ref>\.supabase\.co#${project_url}#" \
      -e "s#sb_publishable_<key>#${publishable_key}#" "$config_file" && rm -f "$config_file.bak"
    echo "Filled in the Supabase url and publishable key in $config_file."
  fi
  echo "Check the community's name and contact email in $config_file."
fi

# ----------------------------------------------------------------- report --

publishable_key="${publishable_key:-$(api_key publishable)}"
failures=0
pass() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$*"; failures=$((failures + 1)); }
skip() { printf '  - %s\n' "$*"; }

step "Report for ${project_url}"

require_database

# Migrations: every file in supabase/migrations/ is applied.
applied=" $(sql "select version from supabase_migrations.schema_migrations" | tr '\n' ' ') "
missing=()
for file in supabase/migrations/*.sql; do
  version="$(basename "$file" | cut -d_ -f1)"
  [[ "$applied" == *" $version "* ]] || missing+=("$(basename "$file")")
done
if [[ ${#missing[@]} -eq 0 ]]; then
  pass "All $(ls supabase/migrations/*.sql | wc -l | tr -d ' ') migrations are applied"
else
  fail "${#missing[@]} migration(s) not applied (run 'supabase db push'): ${missing[*]}"
fi

# Functions.
active="$(supabase functions list --project-ref "$project_ref" -o json 2>/dev/null | json 'd.filter((f) => f.status === "ACTIVE").map((f) => f.slug).join(" ")')"
for fn in accounts storage; do
  if [[ " $active " == *" $fn "* ]]; then
    pass "The $fn function is deployed"
  else
    fail "The $fn function isn't deployed (supabase functions deploy $fn --use-api)"
  fi
done

# Storage secrets.
backend="$(storage_backend)"
names=" $(secret_names) "
lacking=()
for name in $(required_storage_secrets "$backend"); do
  [[ "$names" == *" $name "* ]] || lacking+=("$name")
done
if [[ "$backend" == unknown ]]; then
  fail "STORAGE_BACKEND isn't one of supabase, s3, webdav or drive"
elif [[ ${#lacking[@]} -eq 0 ]]; then
  pass "Storage is set up for $backend"
else
  fail "Storage ($backend) is missing these secrets: ${lacking[*]}"
fi

# Daily snapshot: the broker's secret and the one in Vault match, the job is scheduled.
vault_digest="$(sql "select encode(sha256(decrypted_secret::bytea), 'hex') from vault.decrypted_secrets where name = 'snapshot_secret'")"
vault_url="$(sql "select decrypted_secret from vault.decrypted_secrets where name = 'project_url'")"
if [[ -n "$vault_digest" && "$vault_digest" == "$(secret_digest SNAPSHOT_SECRET)" && "$vault_url" == "$project_url" ]]; then
  pass "The daily snapshot's secrets are set, and match"
else
  fail "The daily snapshot's secrets are missing or don't match (run this script without --check)"
fi
last_run="$(sql "select d.status || ' on ' || to_char(d.start_time, 'YYYY-MM-DD') from cron.job j left join cron.job_run_details d on d.jobid = j.jobid where j.jobname = 'daily-storage-snapshot' order by d.start_time desc nulls last limit 1")"
if [[ -z "$(sql "select 1 from cron.job where jobname = 'daily-storage-snapshot'")" ]]; then
  fail "The daily snapshot isn't scheduled"
else
  pass "The daily snapshot is scheduled${last_run:+ (last run: $last_run)}"
fi

# Self sign-up.
case "$(signup_disabled)" in
  true) pass "Self sign-up is off" ;;
  false) fail "Self sign-up is ON: anyone could make an account (Authentication → Sign In / Providers)" ;;
  *) fail "Couldn't read the project's sign-up setting" ;;
esac

# Coordinators.
coordinators="$(sql "select count(*) from public.profile where 'coordinator' = any(roles) and status = 'active'")"
if [[ "${coordinators:-0}" -gt 0 ]]; then
  pass "There's at least one coordinator ($coordinators)"
else
  fail "There's no coordinator yet"
fi

# The storage broker refuses requests from someone who isn't signed in.
status="$(curl -s -o /dev/null -w '%{http_code}' -X POST "${project_url}/functions/v1/storage" \
  -H "apikey: $publishable_key" -H "Content-Type: application/json" -d '{"action":"health"}')"
if [[ "$status" == 401 || "$status" == 403 ]]; then
  pass "The storage broker refuses requests without a sign-in"
else
  fail "The storage broker answered $status to a request without a sign-in (expected 401)"
fi

# The storage broker reaches the storage, checked as a coordinator.
if [[ -n "${COORDINATOR_EMAIL:-}" && -n "${COORDINATOR_PASSWORD:-}" ]]; then
  body="$(EMAIL="$COORDINATOR_EMAIL" PASSWORD="$COORDINATOR_PASSWORD" node -e \
    'console.log(JSON.stringify({ email: process.env.EMAIL, password: process.env.PASSWORD }))')"
  token="$(curl -fsS -X POST "${project_url}/auth/v1/token?grant_type=password" \
    -H "apikey: $publishable_key" -H "Content-Type: application/json" -d "$body" 2>/dev/null | json 'd.access_token')"
  if [[ -z "$token" ]]; then
    fail "Couldn't sign in as $COORDINATOR_EMAIL to check the storage"
  else
    health="$(curl -sS -X POST "${project_url}/functions/v1/storage" \
      -H "apikey: $publishable_key" -H "Authorization: Bearer $token" \
      -H "Content-Type: application/json" -d '{"action":"health"}' | json 'd.ok ? "ok" : (d.message || d.error || "not ok")')"
    if [[ "$health" == ok ]]; then
      pass "The storage broker can reach the storage"
    else
      fail "The storage broker can't reach the storage: $health"
    fi
  fi
  unset body token
else
  skip "Storage reachability not checked (set COORDINATOR_EMAIL and COORDINATOR_PASSWORD to check it)"
fi

# The site's settings.
if [[ -f "$config_file" ]]; then
  find_checker
  if [[ -z "$checker" ]]; then
    skip "$config_file not checked (no checker: use a release's folder, or install the repo's dependencies)"
  elif node "$checker" "$config_file" > /dev/null 2>&1; then
    if grep -q "$project_url" "$config_file" && grep -q "${publishable_key:-unset}" "$config_file"; then
      pass "$config_file is valid, with this project's url and publishable key"
    else
      fail "$config_file is valid, but its url or publishable key isn't this project's"
    fi
  else
    fail "$config_file has problems: run 'node ${checker} $config_file' to see them"
  fi
else
  skip "No $config_file here (give --config to check one)"
fi

# The published site.
if [[ -n "$site_url" ]]; then
  if [[ "$site_url" != https://* ]]; then
    fail "$site_url isn't HTTPS: browsers only allow the microphone on HTTPS sites"
  elif grep -q "$project_url" <<< "$(curl -fsSL "${site_url}/config/community-config.yaml" 2>/dev/null)"; then
    pass "$site_url serves a config for this project"
  else
    fail "$site_url doesn't serve a config for this project at ${site_url}/config/community-config.yaml"
  fi
else
  skip "Published site not checked (give --site <url> to check it)"
fi

echo
if [[ $failures -eq 0 ]]; then
  bold "All checks passed."
else
  bold "$failures check(s) failed."
  exit 1
fi

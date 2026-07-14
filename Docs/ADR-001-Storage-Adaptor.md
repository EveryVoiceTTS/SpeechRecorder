# Architecture Decision Record

**Date:** 2026-04-21

## Web UI Front-end

### Context

We would like to build the web UI in Angular. The site should have i18n support even though we will only start with English for now. The web UI should be completely modular and separated from the StorageAdapator interface. The UI should be serverless and easy to deploy.

### Styling

**Decision (2026-07-14):** use [Angular Material](https://material.angular.dev) for all styled UI components throughout the app -- buttons, navigation/toolbars, cards, form fields, progress indicators, and similar chrome. Installed via `ng add @angular/material` (Material 3 theming via the `mat.theme()` Sass mixin). Component-specific SCSS should be limited to layout (spacing, sizing) and content that has no Material equivalent (e.g., the large sentence-prompt text required by PRD 6.1/7); it should not re-implement styling Material already provides. Where a custom color is still needed, use the theme's system-level CSS variables (`var(--mat-sys-*)`) instead of hardcoded values, so custom styles stay in sync with the active theme.

This resolves the styling gap this ADR previously left open (component-scoped SCSS with no framework was used as an interim default -- see `Docs/implementation-plan.md` open question 2).

## Application DB

*Decision to make*: do we want to use a cloud-storage based Sqlite db or just use flat file db of sentences and a user-based session json flat file as well. 

## Storage Adaptor System — NRC/HL Recording App

### Context

The 'speech recorder' is intended for distributed deployment: each community runs their own instance. Communities have very different infrastructure needs. Some have access to cloud storage (S3, Google Drive), while others have local servers. Rather than hardcoding a single storage solution, the app uses a storage adaptor architecture that allows any backend to be swapped in via configuration.

This ADR defines the adaptor interface, the two backends to be implemented in v1, and the configuration mechanism.

---

### Decision

Implement a `StorageAdaptor` interface in the application core. All file and metadata operations go through this interface. The specific backend is selected at startup based on `community-config.yaml`. No application logic outside the adaptor layer should reference a storage provider directly.

---

### StorageAdaptor Interface

All backends must implement the following methods. The interface should be defined as a TypeScript interface (or equivalent abstract class/protocol depending on the chosen stack).

```typescript
interface StorageAdaptor {
  // Save a recorded audio clip and its metadata
  saveRecording(clip: ClipRecord): Promise<void>;

  // Save a batch of recorded audio clips and their metadata
  // AP: Not sure if we should limit this to a batch of 5 like in CommonVoice?
  batchSaveRecordings(clips: ClipRecord[]): Promise<void>;

  // Retrieve the next batch of sentences for the speaker queue
  listSentences(filters?: SentenceFilter): Promise<Sentence[]>;

  // Export clips in the specified format from storage backend
  // AP: I'm not sure if we want to be able to export the dataset from within the application...
  //     We might need to discuss this.
  exportDataset(format: ExportFormat, options?: ExportOptions): Promise<ExportResult>;

  // Return backend health/connectivity status
  healthCheck(): Promise<HealthStatus>;

  // Return the active configuration (read-only, for display purposes)
  getConfig(): AdaptorConfig;
}
```

#### Key types

```typescript
interface SentenceFilter {
  languageId: string; // In the UI, this should be selectable in the top-right by the Speaker
  datasetId: string; // In the UI, this should be selectable in the middle of the screen by the Speaker
  randomized: boolean; // In the UI, this should be selectable, but only in the settings (somewhat hidden)
  pattern: string; // In the UI, if we need to filter for a particular pattern, this should be in the settings (somewhat hidden) 
}

interface ClipRecord {
  clipId: string;
  sentenceId: string;
  speakerId: string;
  audioData: Buffer;
  durationMs: number;
  sampleRate: number;
  recordedAt: Date;
}

type ExportFormat = 'everyvoice' | 'json' | 'speech-recorder'; // We can talk about these formats

interface HealthStatus {
  ok: boolean;
  message?: string;
}
```

---

### v1 Backends

#### Backend 1: Google Drive

**Use case:** Communities with existing Google accounts and no server infrastructure. Low technical setup barrier. Works well for small to medium datasets for communities who do not have any gripes with hosting data on Google.

**Authentication:** OAuth 2.0 via Google. The coordinator authenticates once (i.e. speakers don't have to authenticate); the token is stored locally. The app uses the Google Drive API to read/write files in a designated folder.

**Folder structure:**
```
/<community-name>/
  sentences/
    sentences.csv
  recordings/
    <sentence-id>/
      <clip-id>.wav
  metadata/
    clips.psv
  exports/
    <export-name>/
```

**Limitations:**
- Google Drive API has rate limits (we should look into these, but I think most communities will be ok). 
- Might require a paid Google account.
- I'm not totally sure how to save the Google credentials safely for our deployment pipeline. We'll have to look into storing the google-creds.json as a secret or something wherever we deploy.

**Config example:**
```yaml
storage_backend: google_drive
google_drive:
  folder_name: my-community-recordings
  credentials_file: ./google-credentials.json 
```

---

#### Backend 2: S3-Compatible

**Use case:** Communities with $$ and access to cloud object storage.

**Authentication:** Access key + secret key, set via environment variables or config file.

**Object key structure:**
```
<prefix>/sentences/sentences.csv
<prefix>/recordings/<sentence-id>/<clip-id>.wav
<prefix>/metadata/clips.json
<prefix>/exports/<export-name>/
```

**Limitations:**
- Requires an account with an S3-compatible provider.
- Egress costs vary

**Config example:**
```yaml
storage_backend: s3
s3:
  endpoint: https://s3.us-west-002.backblazeb2.com  # omit for AWS
  bucket: my-community-recordings
  prefix: recordings/
  region: us-west-002
  access_key_id: ${S3_ACCESS_KEY_ID}
  secret_access_key: ${S3_SECRET_ACCESS_KEY}
```

---

#### Backend 3: NextCloud (Del To Add)

**Use case:** 

**Authentication:** 

**Object key structure:**

**Limitations:**


**Config example:**


---

### community-config.yaml

Every deployment includes a single `community-config.yaml` at the project root. This file drives both the storage backend selection and community-specific UI settings.

```yaml
# community-config.yaml

community:
  name: "Kwak'wala Language Project"
  language_code: kwk # don't actually enforce ISO
  contact_email: coordinator@example.com

recording:
  target_clips_per_sentence: 5
  min_clip_duration_ms: 1000
  # Decision: anonymous contributors are not allowed. Every recording must
  # be attributed to a registered speaker account (see PRD 6.3), so there is
  # no allow_anonymous_contributors flag -- registration is mandatory, not
  # configurable per community.

storage_backend: google_drive  # or: s3

google_drive:
  folder_name: kwakwala-recordings
  credentials_file: ./google-credentials.json

# s3:
#   bucket: kwakwala-recordings
#   region: us-west-002
#   access_key_id: ${S3_ACCESS_KEY_ID}
#   secret_access_key: ${S3_SECRET_ACCESS_KEY}
```

The application reads this file at startup and instantiates the appropriate adaptor. The rest of the application core is unaware of which backend is active.

---

### Testing

Each backend must be accompanied by an integration test suite that verifies all interface methods against a real or emulated backend:

- Google Drive: use a dedicated test folder; clean up after each test run
- S3: use LocalStack or MinIO for local development; a real bucket for CI

Additionally, a `MockStorageAdaptor` should be implemented that stores everything in memory. This is used for unit testing the application core without any network or filesystem dependencies.

---

### Adding a New Backend

To add a new storage backend (e.g., a local filesystem adaptor, or a personal server):

1. Create a new class that implements the `StorageAdaptor` interface
2. Add a new key to `community-config.yaml` for the backend's configuration
3. Register the backend in the adaptor factory (the single place where config is read and the adaptor is instantiated)
4. Write integration tests
5. Document the config options in the operator guide

No changes to the application core are required.

---

### Alternatives Considered

**Single hardcoded backend (e.g., S3 only):** Simpler to implement, but excludes communities without cloud storage access or budget for object storage fees.

**Database-backed storage (PostgreSQL + file storage):** Adds significant operational complexity for community operators.

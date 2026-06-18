import { parse } from "yaml";
import type { CommunityConfig } from "./types";

/**
 * Parses the source YAML community configuration into a CommunityConfig type.
 *
 * @param yamlText - the string contents of the configuration file.
 */
export function parseCommunityConfig(yamlText: string): CommunityConfig | null {
  // This is intended as a placeholder until we implement configuration
  // validation. Libraries like `zod` could be useful to validate and transition
  // between the differently named parameters (e.g. accessKeyId vs access_key_id)

  const yamlConfig = parse(yamlText);

  let backendConfig: CommunityConfig["backendConfig"] | null = null;
  switch (yamlConfig.storage_backend) {
    case "s3":
      backendConfig = {
        endpoint: yamlConfig.s3.endpoint,
        bucket: yamlConfig.s3.bucket,
        prefix: yamlConfig.s3.prefix,
        region: yamlConfig.s3.region,
        accessKeyId: yamlConfig.s3.access_key_id,
        secretAccessKey: yamlConfig.s3.secret_access_key,
        forcePathStyle: yamlConfig.s3.force_path_style || false,
      };
      break;

    case "google_drive":
      console.warn("todo: implement google drive storage configuration");
      break;

    case "nextcloud":
      console.warn("todo: implement nextcloud storage configuration");
      break;

    case "local":
      backendConfig = {};
      break;

    case "memory":
      backendConfig = {};
      break;
  }

  if (!backendConfig) {
    return null;
  }

  return {
    backend: yamlConfig.storage_backend,
    localBackup: yamlConfig.local_backup || false,
    community: {
      name: yamlConfig.community.name,
      languageCode: yamlConfig.community.language_code,
      contactEmail: yamlConfig.community.contact_email,
    },
    recording: {
      targetClipsPerSentence: yamlConfig.target_clips_per_sentence,
      minClipDurationMs: yamlConfig.min_clip_duration_ms,
      maxClipDurationMs: yamlConfig.max_clip_duration_ms,
      samplingRate: yamlConfig.sampling_rate,
    },
    backendConfig,
  };
}

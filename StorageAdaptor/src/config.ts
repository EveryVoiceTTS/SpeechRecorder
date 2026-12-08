import { parse } from "yaml";
import * as v from "valibot";
import { err, ok, Result } from "neverthrow";

/** Fully inferred TypeScript type representing a validated Google Drive backend
 * configuration. */
export type GoogleDriveConfig = v.InferOutput<typeof GoogleDriveConfigSchema>;

/** Fully inferred TypeScript type representing a validated S3 backend
 * configuration. */
export type S3Config = v.InferOutput<typeof S3ConfigSchema>;
/** Fully inferred TypeScript type representing a validated WebDAV backend
 * configuration. */
export type WebDAVConfig = v.InferOutput<typeof WebDAVConfigSchema>;

/**
 * Whether speakers keep an extra copy of their recordings on their own device:
 * - `off`: never.
 * - `optional`: each speaker chooses, per device (browsers that support it).
 * - `always`: every speaker on a supporting browser is asked for a folder.
 */
export const DEVICE_COPY_OPTIONS = ["off", "optional", "always"] as const;

/** `recording.max_clip_duration_ms` when the config leaves it out. */
export const DEFAULT_MAX_CLIP_DURATION_MS = 15_000;
/** The highest `recording.max_clip_duration_ms` allowed. */
export const MAX_CLIP_DURATION_CEILING_MS = 30_000;
export type DeviceCopy = (typeof DEVICE_COPY_OPTIONS)[number];

/** Fully inferred TypeScript type representing a validated configuration. */
export type CommunityConfig = v.InferOutput<typeof CommunityConfigSchema>;

/**
 * Represents the structured errors that can occur during the configuration
 * lifecycle.
 */
export type ConfigError =
  | {
      /** Indicates a syntax error occurred while parsing the raw YAML string. */
      source: "yaml";

      /** The detailed parsing error message or syntax stack trace. */
      message: string;
    }
  | {
      /** Indicates the YAML syntax was valid, but the data failed schema
       * validation rules. */
      source: "validation";

      /** A list of specific fields that failed validation along with their
       * error messages. */
      errors: { field: string; message: string }[];
    };

/**
 * Represents the result of parsing and validating the community configuration
 * file.
 *
 * Returns an `Ok` wrapping a valid `CommunityConfig` object, or an `Err`
 * containing a structured `ConfigError`.
 */
export type ConfigResult = Result<CommunityConfig, ConfigError>;

/**
 * Parses the source YAML community configuration into a CommunityConfig type.
 *
 * @param yamlText - the string contents of the configuration file.
 */
export function parseCommunityConfig(yamlText: string): ConfigResult {
  return safeYamlParse(yamlText).andThen((rawObj) => {
    const validation = v.safeParse(CommunityConfigSchema, rawObj);

    if (!validation.success) {
      return err<never, ConfigError>({
        source: "validation",
        errors: validation.issues.map((issue) => ({
          field: v.getDotPath(issue) ?? "root",
          message: issue.message,
        })),
      });
    }

    return ok(validation.output as CommunityConfig);
  });
}

export type GoogleAuthServiceConfig = v.InferOutput<
  typeof GoogleAuthServiceSchema
>;

/*
 * Backend settings. Since 2026-12-02 these are no longer read from the public
 * community-config.yaml; they describe the adaptors' constructor arguments, and
 * are exported so the storage broker can validate its own settings with them.
 */

/** Schema for the Google Drive backend configuration. */
export const GoogleDriveConfigSchema = v.pipe(
  v.object({
    type: v.literal("google_drive"),
    root_folder_id: v.pipe(v.string(), v.nonEmpty()),
    //credentials_file: v.pipe(v.string(), v.nonEmpty()),
  }),
  camelCaseTransform(),
);

/** Schema for the S3 backend configuration. */
export const S3ConfigSchema = v.pipe(
  v.object({
    type: v.literal("s3"),
    endpoint: v.optional(v.string()),
    bucket: v.pipe(v.string(), v.nonEmpty()),
    prefix: v.pipe(v.string(), v.nonEmpty()),
    region: v.pipe(v.string(), v.nonEmpty()),
    access_key_id: v.pipe(v.string(), v.nonEmpty()),
    secret_access_key: v.pipe(v.string(), v.nonEmpty()),
    force_path_style: v.optional(v.boolean(), false),
  }),
  camelCaseTransform(),
);
/**
 * Schema for WebDav backend
 *
 * The username and password are no longer read from the public community
 * config (2026-12-02); they will be storage broker secrets.
 */
export const WebDAVConfigSchema = v.pipe(
  v.object({
    type: v.literal("webdav"),
    end_point: v.pipe(v.string(), v.nonEmpty()),
    root_folder: v.pipe(v.string(), v.nonEmpty()),
    username: v.optional(v.string()),
    password: v.optional(v.string()),
  }),
  camelCaseTransform(),
);

/** Schema for Google Services authentication */
const GoogleAuthServiceSchema = v.pipe(
  v.object({
    type: v.literal("google"),
    client_id: v.pipe(v.string(), v.nonEmpty()),
    redirect_uri: v.pipe(v.string(), v.nonEmpty()),
  }),
  camelCaseTransform(),
);

/** Schema for Auth0 authentication */
const Auth0ServiceSchema = v.pipe(
  v.object({
    type: v.literal("auth0"),
  }),
  camelCaseTransform(),
);

/** Authentication schema for Supabase. */
const SupabaseAuthSchema = v.pipe(
  v.object({
    type: v.literal("supabase"),
    url: v.pipe(v.string(), v.nonEmpty()),
    publishable_key: v.pipe(v.string(), v.nonEmpty()),
  }),
  camelCaseTransform(),
);

/** Schema for no authentication services */
const NoAuthenticationSchema = v.pipe(
  v.object({
    type: v.literal("none"),
  }),
  v.transform((input) => camelCaseKeys(input) as Camelized<typeof input>),
);

/** Schema for the community configuration. */
const CommunityConfigSchema = v.pipe(
  v.object({
    community: v.pipe(
      v.object({
        name: v.pipe(v.string(), v.nonEmpty()),
        language_code: v.pipe(v.string(), v.nonEmpty()),
        contact_email: v.pipe(v.string(), v.nonEmpty(), v.email()),
      }),
      camelCaseTransform(),
    ),

    /**
     * Where recordings go is decided by the sign-in type, not configured here
     * (decided 2026-12-02): with Supabase, always through the storage broker,
     * whose secrets choose the backend; without it (development), in memory.
     * Only an extra copy on the speaker's device is configurable.
     */
    storage: v.optional(
      v.pipe(
        v.object({
          device_copy: v.optional(
            v.picklist(DEVICE_COPY_OPTIONS),
            "off" as DeviceCopy,
          ),
        }),
        camelCaseTransform(),
      ),
      { device_copy: "off" as DeviceCopy },
    ),

    // Removed settings, refused with a pointer to their replacement.
    backend: v.optional(
      v.never(
        "`backend` was removed: storage is set up in the storage broker's secrets, not in this public file (see the Supabase setup guide).",
      ),
    ),
    local_backup: v.optional(
      v.never("`local_backup` was replaced by `storage.device_copy`."),
    ),

    authentication: v.optional(
      v.variant("type", [
        GoogleAuthServiceSchema,
        Auth0ServiceSchema,
        SupabaseAuthSchema,
        NoAuthenticationSchema,
      ]),
      () => ({
        type: "none",
      }),
    ),

    recording: v.pipe(
      v.object({
        min_clip_duration_ms: v.pipe(v.number(), v.minValue(1)),
        // Recording stops at this length. 15 s by default, and at most 30 s
        // (decided 2026-12-08): shorter clips suit TTS data and are quicker
        // to review. The storage broker refuses longer clips too.
        max_clip_duration_ms: v.optional(
          v.pipe(
            v.number(),
            v.minValue(1),
            v.maxValue(
              MAX_CLIP_DURATION_CEILING_MS,
              "max_clip_duration_ms can be at most 30000 (30 seconds).",
            ),
          ),
          DEFAULT_MAX_CLIP_DURATION_MS,
        ),
        sampling_rate: v.picklist([16000, 22050, 24000, 44100, 48000, 96000]),
      }),

      v.forward(
        v.check(
          (val) => val.max_clip_duration_ms > val.min_clip_duration_ms,
          ({ input }) =>
            `Maximum clip duration (${input.max_clip_duration_ms}ms) should be greater than the minimum clip duration (${input.min_clip_duration_ms}ms).`,
        ),
        ["max_clip_duration_ms"],
      ),
      camelCaseTransform(),
    ),
  }),

  camelCaseTransform(),
);

/**
 * Safely parses a raw YAML string into an unverified JavaScript structure.
 * Intercepts any native parsing exceptions thrown by the underlying engine and
 * wraps them into a type-safe `Result` object.
 *
 * @param text - The raw YAML string content to be parsed.
 * @returns An `Ok` containing the parsed syntax as an `unknown` type, or an
 * `Err` containing a structured `"yaml"` `ConfigError`.
 */
const safeYamlParse: (text: string) => Result<unknown, ConfigError> =
  Result.fromThrowable(
    (text: string) => parse(text),
    (err): ConfigError => {
      return {
        source: "yaml",
        message: err instanceof Error ? err.message : `${err}`,
      };
    },
  );

type SnakeToCamel<S extends string> = S extends `${infer T}_${infer U}`
  ? `${T}${Capitalize<SnakeToCamel<U>>}`
  : S;

type Camelized<T> = {
  [K in keyof T as SnakeToCamel<string & K>]: T[K];
};

function camelCaseKey(key: string): string {
  return key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function camelCaseKeys<T extends Record<string, unknown>>(
  obj: T,
): Camelized<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any = {};
  for (const [k, v] of Object.entries(obj)) {
    out[camelCaseKey(k)] = v;
  }
  return out;
}

/**
 * Creates a Valibot transform that converts object keys from snake_case to
 * camelCase.
 *
 * Intended to be used in a `v.pipe(...)` after a schema that parses snake_case
 * input (for example YAML or JSON configuration). The transform returns the
 * same object with keys converted to camelCase while preserving TypeScript type
 * inference through the `Camelized<T>` mapped type.
 *
 * @returns A Valibot transform that maps snake_case keys to camelCase.
 */
function camelCaseTransform<T extends Record<string, unknown>>() {
  return v.transform((input: T) => camelCaseKeys(input));
}

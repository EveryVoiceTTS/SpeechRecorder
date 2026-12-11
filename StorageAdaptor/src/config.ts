import { parse } from "yaml";
import * as v from "valibot";
import { err, ok, Result } from "neverthrow";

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

/**
 * One reason a person can choose from a list (a skip reason or an invalid
 * reason): trimmed, not empty, and at most 150 characters.
 */
const ReasonSchema = (what: string) =>
  v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(`${what} can't be empty.`),
    v.maxLength(150, `${what} can be at most 150 characters.`),
  );

/** Schema for the community configuration. */
const CommunityConfigSchema = v.pipe(
  v.object({
    community: v.pipe(
      v.object({
        name: v.pipe(v.string(), v.nonEmpty()),
        // `language_code` was removed on 2026-12-11: languages live in the
        // database. Older files that still have it are fine, since keys this
        // schema doesn't know are ignored.
        // Shown on the sign-in page, for questions ("Questions? Contact ...").
        contact_email: v.pipe(v.string(), v.nonEmpty(), v.email()),
        // The font prompts are shown in (added 2026-12-08), for writing systems
        // BC Sans, the default, doesn't cover. `url` is a font file, relative
        // to the config file (or a full URL).
        prompt_font: v.optional(
          v.object({
            family: v.pipe(v.string(), v.trim(), v.nonEmpty()),
            url: v.pipe(v.string(), v.trim(), v.nonEmpty()),
          }),
        ),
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
        // Reasons a speaker can choose when skipping a prompt (added
        // 2026-12-08). None by default, which leaves only the "Other" text box.
        // Each fits the 150 characters a skip reason is stored with.
        skip_reasons: v.optional(v.array(ReasonSchema("A skip reason")), []),
        // Also offer "Other", with a text box for the speaker's own reason.
        // On by default, so a config without skip_reasons still has a text box.
        allow_other_skip_reason: v.optional(v.boolean(), true),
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

    // The Review page (added 2026-12-10). Optional: without it, a reviewer
    // marking a clip invalid gets only a text box for the reason.
    // TODO: move invalid_reasons and skip_reasons into the database, so
    // coordinators can edit them on the Admin page without editing this file
    // (see internal_documentation/status.md, §4).
    review: v.optional(
      v.pipe(
        v.object({
          // Reasons a reviewer can choose when marking a clip invalid. None
          // by default, which leaves only the "Other" text box.
          invalid_reasons: v.optional(
            v.array(ReasonSchema("An invalid reason")),
            [],
          ),
          // Also offer "Other", with a text box for the reviewer's own
          // reason. On by default, like allow_other_skip_reason.
          allow_other_invalid_reason: v.optional(v.boolean(), true),
        }),
        camelCaseTransform(),
      ),
      { invalid_reasons: [], allow_other_invalid_reason: true },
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

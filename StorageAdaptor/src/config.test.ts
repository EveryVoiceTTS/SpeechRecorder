import { describe, expect, it } from "vitest";
import { parseCommunityConfig } from "./config";

describe("parseCommunityConfig()", () => {
  const base = `
    community:
      name: Sample community
      contact_email: email@test.com
    recording:
      min_clip_duration_ms: 200
      max_clip_duration_ms: 5000
      sampling_rate: 48000
  `;

  describe("Valid Configurations", () => {
    it("defaults to no device copy and no authentication", () => {
      const config = parseCommunityConfig(base)._unsafeUnwrap();

      expect(config.storage.deviceCopy).toBe("off");
      expect(config.authentication.type).toBe("none");
    });

    it("still accepts older files with community.language_code, which is no longer used", () => {
      const config = parseCommunityConfig(
        base.replace(
          "      name: Sample community\n",
          "      name: Sample community\n      language_code: en\n",
        ),
      )._unsafeUnwrap();

      expect(config.community.name).toBe("Sample community");
      expect(config.community).not.toHaveProperty("languageCode");
    });

    it("stops recordings at 15 seconds unless the config says otherwise", () => {
      const config = parseCommunityConfig(
        base.replace("      max_clip_duration_ms: 5000\n", ""),
      )._unsafeUnwrap();

      expect(config.recording.maxClipDurationMs).toBe(15000);
    });

    it("offers only a free-text skip reason unless the config lists some", () => {
      const config = parseCommunityConfig(base)._unsafeUnwrap();

      expect(config.recording.skipReasons).toEqual([]);
      expect(config.recording.allowOtherSkipReason).toBe(true);
    });

    it("reads the skip reasons, and whether to allow another", () => {
      const config = parseCommunityConfig(
        base.replace(
          "      sampling_rate: 48000\n",
          `      sampling_rate: 48000
      skip_reasons:
        - The prompt has a mistake in it
        - "  I don't know how to say it  "
      allow_other_skip_reason: false
`,
        ),
      )._unsafeUnwrap();

      expect(config.recording.skipReasons).toEqual([
        "The prompt has a mistake in it",
        "I don't know how to say it",
      ]);
      expect(config.recording.allowOtherSkipReason).toBe(false);
    });

    it("offers only a free-text invalid reason unless the config lists some", () => {
      const config = parseCommunityConfig(base)._unsafeUnwrap();

      expect(config.review.invalidReasons).toEqual([]);
      expect(config.review.allowOtherInvalidReason).toBe(true);
    });

    it("reads the invalid reasons, and whether to allow another", () => {
      const config = parseCommunityConfig(
        `${base}
    review:
      invalid_reasons:
        - Background noise
        - "  Cut off at the end  "
      allow_other_invalid_reason: false
`,
      )._unsafeUnwrap();

      expect(config.review.invalidReasons).toEqual([
        "Background noise",
        "Cut off at the end",
      ]);
      expect(config.review.allowOtherInvalidReason).toBe(false);
    });

    it("refuses an empty invalid reason", () => {
      const result = parseCommunityConfig(
        `${base}
    review:
      invalid_reasons:
        - "   "
`,
      );

      expect(result.isErr()).toBe(true);
    });

    it("reads an optional prompt font, and leaves it out by default", () => {
      expect(
        parseCommunityConfig(base)._unsafeUnwrap().community.promptFont,
      ).toBeUndefined();

      const config = parseCommunityConfig(
        base.replace(
          "      contact_email: email@test.com\n",
          `      contact_email: email@test.com
      prompt_font:
        family: Noto Sans Canadian Aboriginal
        url: fonts/NotoSansCanadianAboriginal.woff2
`,
        ),
      )._unsafeUnwrap();

      expect(config.community.promptFont).toEqual({
        family: "Noto Sans Canadian Aboriginal",
        url: "fonts/NotoSansCanadianAboriginal.woff2",
      });
    });

    it.each(["off", "optional", "always"])(
      "accepts storage.device_copy: %s",
      (deviceCopy) => {
        const config = parseCommunityConfig(
          `${base}
    storage:
      device_copy: ${deviceCopy}
    authentication:
      type: supabase
      url: https://example.supabase.co
      publishable_key: pk
`,
        )._unsafeUnwrap();

        expect(config.storage.deviceCopy).toBe(deviceCopy);
        expect(config.authentication.type).toBe("supabase");
      },
    );
  });

  describe("Removed storage settings", () => {
    it.each([
      ["backend", "\n    backend:\n      type: s3"],
      ["local_backup", "\n    local_backup: true"],
    ])("refuses %s with a pointer to its replacement", (field, extra) => {
      const error = parseCommunityConfig(base + extra)._unsafeUnwrapErr();

      expect(error.source === "validation" && error.errors).toEqual([
        { field, message: expect.stringMatching(/removed|replaced/) },
      ]);
    });

    it("refuses an unknown device_copy value", () => {
      const error = parseCommunityConfig(
        `${base}
    storage:
      device_copy: sometimes
`,
      )._unsafeUnwrapErr();

      expect(error.source === "validation" && error.errors[0].field).toBe(
        "storage.device_copy",
      );
    });
  });

  describe("Invalid Configurations", () => {
    it("malformed YAML syntax", () => {
      const yaml = `
            invalid-yaml-here: :: true
          `;

      const result = parseCommunityConfig(yaml);

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.source).toBe("yaml");
      }
    });

    it("missing required community and recording fields", () => {
      const yaml = `
            recording:
          `;

      const result = parseCommunityConfig(yaml);

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.source).toBe("validation");
        if (result.error.source === "validation") {
          expect(result.error.errors).toHaveLength(2);
          expect(result.error.errors.map((e) => e.field)).toEqual(
            expect.arrayContaining(["community", "recording"]),
          );
        }
      }
    });

    it("invalid email address and invalid sampling rate", () => {
      const yaml = `
              community:
                name: Community Name
                contact_email: test @test.com
              recording:
                min_clip_duration_ms: 200
                max_clip_duration_ms: 5000
                sampling_rate: 48001
              `;

      const result = parseCommunityConfig(yaml);

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.source).toBe("validation");
        if (result.error.source === "validation") {
          expect(result.error.errors).toHaveLength(2);
          expect(result.error.errors.map((e) => e.field)).toEqual(
            expect.arrayContaining([
              "community.contact_email",
              "recording.sampling_rate",
            ]),
          );
        }
      }
    });

    it("refuses a maximum clip length over 30 seconds", () => {
      const result = parseCommunityConfig(
        base.replace(
          "max_clip_duration_ms: 5000",
          "max_clip_duration_ms: 30001",
        ),
      );

      expect(result.isErr()).toBe(true);
      if (result.isErr() && result.error.source === "validation") {
        expect(result.error.errors[0].field).toBe(
          "recording.max_clip_duration_ms",
        );
        expect(result.error.errors[0].message).toContain("at most 30000");
      }
    });

    it("invalid min/max clip durations", () => {
      const yaml = `
              community:
                name: Community Name
                contact_email: test@test.com
              recording:
                min_clip_duration_ms: 20000
                max_clip_duration_ms: 5000
                sampling_rate: 48000
              `;

      const result = parseCommunityConfig(yaml);

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.source).toBe("validation");
        if (result.error.source === "validation") {
          expect(result.error.errors).toHaveLength(1);
          expect(result.error.errors[0].field).toBe(
            "recording.max_clip_duration_ms",
          );
        }
      }
    });
  });
});

import { describe, expect, it } from "vitest";
import { parseCommunityConfig } from "./config";

describe("parseCommunityConfig()", () => {
  const base = `
    community:
      name: Sample community
      language_code: en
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

    it("stops recordings at 15 seconds unless the config says otherwise", () => {
      const config = parseCommunityConfig(
        base.replace("      max_clip_duration_ms: 5000\n", ""),
      )._unsafeUnwrap();

      expect(config.recording.maxClipDurationMs).toBe(15000);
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
                language_code: en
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
                language_code: en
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

import { describe, expect, it, test } from "vitest";
import { parseCommunityConfig } from "./config";

describe("parseCommunityConfig()", () => {
  describe("Valid Configurations", () => {
    it("should successfully parse a local backend", () => {
      const yaml = `
          community:
            name: "Dev Community"
            language_code: "en"
            contact_email: "test@test.com"

          backend:
            type: local

          recording:
            target_clips_per_sentence: 1
            min_clip_duration_ms: 200
            max_clip_duration_ms: 5000
            sampling_rate: 48000
        `;

      const result = parseCommunityConfig(yaml);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.backend.type).toBe("local");
      }
    });

    it("should successfully parse a google drive backend", () => {
      const yaml = `
          local_backup: false
          community:
            name: Cloud Community
            language_code: fr
            contact_email: cloud@test.com

          backend:
            type: google_drive
            folder_name: "backups"
            credentials_file: "/path/to/creds.json"

          recording:
            target_clips_per_sentence: 1
            min_clip_duration_ms: 200
            max_clip_duration_ms: 5000
            sampling_rate: 48000

          authentication:
            type: google
            client_id: abc-123
        `;
      const result = parseCommunityConfig(yaml);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.backend.type).toBe("google_drive");
      }
    });

    it("should successfully parse an S3 backend", () => {
      const yaml = `
          local_backup: false
          community:
            name: Cloud Community
            language_code: fr
            contact_email: cloud@test.com

          backend:
            type: s3
            endpoint: http://endpoint.com
            bucket: bucket_name
            prefix: prefix
            region: eastus1
            access_key_id: access-key-id
            secret_access_key: a-secret

          recording:
            target_clips_per_sentence: 1
            min_clip_duration_ms: 200
            max_clip_duration_ms: 5000
            sampling_rate: 48000
        `;
      const result = parseCommunityConfig(yaml);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.backend.type).toBe("s3");
      }
    });

    it("should verify that google drives are using google auth service", () => {
      const yaml = `
              local_backup: false
              community:
                name: Cloud Community
                language_code: fr
                contact_email: cloud@test.com

              backend:
                type: google_drive
                folder_name: "backups"
                credentials_file: "/path/to/creds.json"

              recording:
                target_clips_per_sentence: 1
                min_clip_duration_ms: 200
                max_clip_duration_ms: 5000
                sampling_rate: 48000
            `;
      const result = parseCommunityConfig(yaml);

      expect(result.isErr()).toBe(true);
      result.match(
        () => {
          expect.fail("we should not have succeeded");
        },
        (err) => {
          expect(err.source).toBe("validation");
          if (err.source === "validation") {
            expect(err.errors).toHaveLength(1);
            expect(err.errors[0].field).toBe("authentication");
          }
        },
      );
    });
  });

  describe("Invalid Configurations", () => {
    it("malformed YAML syntax", () => {
      const yaml = `
            local_backup: true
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
            backend:
              type: local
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
              backend:
                type: "local"
              recording:
                target_clips_per_sentence: 1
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

    it("invalid min/max clip durations", () => {
      const yaml = `
              community:
                name: Community Name
                language_code: en
                contact_email: test@test.com
              backend:
                type: "local"
              recording:
                target_clips_per_sentence: 1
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

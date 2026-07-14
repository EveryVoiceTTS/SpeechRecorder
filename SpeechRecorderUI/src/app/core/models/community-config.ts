/**
 * The subset of `community-config.yaml` the UI cares about (display +
 * recording rules). Storage-backend fields are intentionally omitted --
 * per the ADR, application logic outside the adaptor layer should never
 * reference a storage provider directly.
 *
 * Field names mirror the camelCased output of StorageAdaptor/src/config.ts's
 * parser, which is the actual implemented schema. The ADR's own example
 * config disagrees with that schema in places (e.g. it shows a
 * `recording.allow_anonymous_contributors` flag that doesn't exist in the
 * real parser) -- see Docs/implementation-plan.md open questions 5 and 12.
 */
export interface CommunityConfig {
  community: {
    name: string;
    languageCode: string;
    contactEmail: string;
  };
  recording: {
    targetClipsPerSentence: number;
    minClipDurationMs: number;
    maxClipDurationMs: number;
    samplingRate: 16000 | 22050 | 24000 | 44100 | 48000 | 96000;
  };
  localBackup: boolean;
}

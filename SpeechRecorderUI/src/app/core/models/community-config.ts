/**
 * The subset of `community-config.yaml` the UI cares about (display +
 * recording rules). Storage-backend fields are intentionally omitted --
 * per the ADR, application logic outside the adaptor layer should never
 * reference a storage provider directly.
 *
 * Field names mirror the camelCased output of StorageAdaptor/src/config.ts's
 * parser, which is the actual implemented schema.
 *
 * Decided: anonymous contributors are not allowed -- every recording must
 * be attributed to a registered speaker account (PRD 6.3), so there is no
 * `allowAnonymousContributors` field here, and the ADR's
 * community-config.yaml example was corrected to match (it previously
 * showed a `recording.allow_anonymous_contributors` flag that didn't exist
 * in the real parser -- see Docs/implementation-plan.md open questions 5
 * and 12, now resolved).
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

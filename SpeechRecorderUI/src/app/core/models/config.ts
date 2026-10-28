/**
 *
 * Field names mirror the camelCased output of StorageAdaptor/src/config.ts's
 * parser, which is the actual implemented schema.
 *
 * Decided: anonymous contributors are not allowed -- every recording must
 * be attributed to a registered speaker account (PRD 6.3), so there is no
 * `allowAnonymousContributors` field here, and the ADR's
 * community-config.yaml example was corrected to match (it previously
 * showed a `recording.allow_anonymous_contributors` flag that didn't exist
 * in the real parser -- see internal_documentation/implementation-plan.md open questions 5
 * and 12, now resolved).
 */

import { type CommunityConfig as StorageCommunityConfig } from '@speech-recorder/storage-adaptor';

/**
 * The subset of `community-config.yaml` the UI cares about (display +
 * recording rules). Storage-backend fields are intentionally omitted --
 * per the ADR, application logic outside the adaptor layer should never
 * reference a storage provider directly.
 */
export type CommunityConfig = Pick<StorageCommunityConfig, 'community' | 'recording'>;

/**
 * The subset of `community-config.yaml` to configure authentication services.
 */
export type AuthConfig = StorageCommunityConfig['authentication'];

/**
 * The subset of `community-config.yaml` to configure storage services.
 */
export type StorageConfig = Pick<StorageCommunityConfig, 'backend' | 'localBackup'>;

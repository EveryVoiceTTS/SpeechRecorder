import { Service } from '@angular/core';

import { CommunityConfig } from '../models/community-config';

/**
 * Provides the active community configuration.
 *
 * TODO: this is hardcoded (mirroring
 * StorageAdaptor/mock/community-config-memory.yaml) rather than loaded from
 * a real `community-config.yaml`. A real implementation would fetch the file
 * at startup and parse it with the same schema as
 * StorageAdaptor/src/config.ts -- this is where that would plug in.
 */
@Service()
export class ConfigService {
  private readonly config: CommunityConfig = {
    community: {
      name: 'Example Language Project',
      languageCode: 'xyz',
      contactEmail: 'coordinator@example.com',
    },
    recording: {
      targetClipsPerSentence: 5,
      minClipDurationMs: 1000,
      maxClipDurationMs: 30000,
      samplingRate: 48000,
    },
    localBackup: false,
  };

  getConfig(): CommunityConfig {
    return this.config;
  }
}

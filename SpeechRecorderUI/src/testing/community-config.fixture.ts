// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-16.

import { CommunityConfig } from '@/app/core/models/community-config';

/**
 * Default typed community config fixture for unit tests.
 */
export function createTestCommunityConfig(): CommunityConfig {
  return {
    community: {
      name: 'Test Community',
      languageCode: 'en',
      contactEmail: 'test@example.com',
    },
    recording: {
      targetClipsPerSentence: 3,
      minClipDurationMs: 100,
      maxClipDurationMs: 10000,
      samplingRate: 48000,
    },
    localBackup: false,
  };
}

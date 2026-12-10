// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-16.

import type { CommunityConfig, AuthConfig, StorageConfig } from '@/app/core/models/config';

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
      minClipDurationMs: 100,
      maxClipDurationMs: 10000,
      samplingRate: 48000,
      skipReasons: [],
      allowOtherSkipReason: true,
    },
    review: {
      invalidReasons: [],
      allowOtherInvalidReason: true,
    },
  };
}

export function createTestAuthConfig(): AuthConfig {
  return {
    type: 'none',
  };
}

export function createStorageConfig(): StorageConfig {
  return { deviceCopy: 'off' };
}

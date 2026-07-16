// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-16.

import { Provider } from '@angular/core';

import { ConfigService } from '@/app/core/services/config';
import {
  createStorageConfig,
  createTestAuthConfig,
  createTestCommunityConfig,
} from './community-config.fixture';

/**
 * Provides ConfigService with a stable default config for unit tests.
 */
export function provideTestConfigService(): Provider {
  return {
    provide: ConfigService,
    useValue: {
      getConfig: createTestCommunityConfig,
      getAuthConfig: createTestAuthConfig,
      getStorageConfig: createStorageConfig,
    },
  };
}

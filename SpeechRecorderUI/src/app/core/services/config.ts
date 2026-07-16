// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: unknown) on 2026-07-15.

import { Service } from '@angular/core';
import { parseCommunityConfig } from '@speech-recorder/storage-adaptor';

import { environment } from '@/environments/environment';
import type { CommunityConfig, AuthConfig, StorageConfig } from '../models/config';

const DEV_CONFIG_KEY = 'speechrecorder.dev.communityConfigPath';

const loadNotCalledError = new Error(
  'Config not loaded. Ensure ConfigService.load() runs at app startup.',
);

/**
 * Provides the active community configuration.
 */
@Service()
export class ConfigService {
  private config: CommunityConfig | null = null;
  private authConfig: AuthConfig | null = null;
  private storageConfig: StorageConfig | null = null;

  async load(): Promise<void> {
    const configPath = this.resolveConfigPath();
    const response = await fetch(configPath);

    if (!response.ok) {
      throw new Error(`Failed to load config (${response.status}): ${configPath}`);
    }

    const yamlText = await response.text();
    const parseResult = parseCommunityConfig(yamlText);

    parseResult.match(
      (parsed) => {
        this.config = { community: parsed.community, recording: parsed.recording };
        this.authConfig = parsed.authentication;
        this.storageConfig = { backend: parsed.backend, localBackup: parsed.localBackup };
      },
      (err) => {
        if (err.source === 'yaml') {
          throw new Error(`Invalid YAML in ${configPath}: ${err.message}`);
        }

        throw new Error(
          `Invalid community config in ${configPath}: ${err.errors
            .map((e) => `${e.field}: ${e.message}`)
            .join(', ')}`,
        );
      },
    );
  }

  getConfig(): CommunityConfig {
    if (this.config) return this.config;
    throw loadNotCalledError;
  }

  getStorageConfig(): StorageConfig {
    if (this.storageConfig) return this.storageConfig;
    throw loadNotCalledError;
  }

  getAuthConfig(): AuthConfig {
    if (this.authConfig) return this.authConfig;
    throw loadNotCalledError;
  }

  private resolveConfigPath(): string {
    const fallback = environment.communityConfigPath;

    // Production: fixed config path only.
    if (environment.production) {
      return fallback;
    }

    // Dev-only override from query param.
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('communityConfig');
    if (fromQuery) {
      sessionStorage.setItem(DEV_CONFIG_KEY, fromQuery);
      return fromQuery;
    }

    // Dev-only fallback to previously selected override.
    const fromSession = sessionStorage.getItem(DEV_CONFIG_KEY);
    return fromSession || fallback;
  }
}

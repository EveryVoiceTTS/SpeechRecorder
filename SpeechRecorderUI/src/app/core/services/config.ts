// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: unknown) on 2026-07-15.

import { Service } from '@angular/core';
import { parseCommunityConfig } from '@speech-recorder/storage-adaptor';

import { environment } from '@/environments/environment';
import { CommunityConfig } from '../models/community-config';

const DEV_CONFIG_KEY = 'speechrecorder.dev.communityConfigPath';

/**
 * Provides the active community configuration.
 */
@Service()
export class ConfigService {
  private config: CommunityConfig | null = null;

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
        this.config = parsed;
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
    if (!this.config) {
      throw new Error('Config not loaded. Ensure ConfigService.load() runs at app startup.');
    }
    return this.config;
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

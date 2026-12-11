// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: unknown) on 2026-07-15.

import { Service } from '@angular/core';
import { parseCommunityConfig } from '@speech-recorder/storage-adaptor';

import { environment } from '@/environments/environment';
import type { CommunityConfig, AuthConfig, StorageConfig } from '../models/config';
import { applyPromptFont } from '../prompt-font';
import { refuseNoSignInInProduction } from '../startup-error';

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
    // Resolved against <base href>, so a relative path works under any site path.
    const configUrl = new URL(configPath, document.baseURI);
    const response = await fetch(configUrl);

    if (!response.ok) {
      throw new Error(`Failed to load config (${response.status}): ${configPath}`);
    }

    const yamlText = await response.text();
    const parseResult = parseCommunityConfig(yamlText);

    parseResult.match(
      (parsed) => {
        refuseNoSignInInProduction(parsed.authentication.type, environment.production);
        this.config = {
          community: parsed.community,
          recording: parsed.recording,
          review: parsed.review,
        };
        this.authConfig = parsed.authentication;
        this.storageConfig = parsed.storage;
        applyPromptFont(parsed.community.promptFont, configUrl);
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

  /**
   * Resolves the community config path to load at runtime.
   *
   * This override behavior is intentionally non-production: it is enabled only
   * when `environment.allowConfigPathOverride` is true (used for development
   * and user-testing on deployed environments).
   *
   * Purpose:
   * - Supports a `communityConfig` query parameter so testers can provide a
   *   local app-relative config path override.
   * - Persists a valid override in `sessionStorage` so page reloads continue to
   *   use the same config.
   *
   * Behavior:
   * - Returns `environment.communityConfigPath` when overrides are disabled.
   * - Otherwise, prefers a valid `communityConfig` query value.
   * - Falls back to the last valid session-stored override.
   * - Finally falls back to `environment.communityConfigPath`.
   */
  private resolveConfigPath(): string {
    const fallback = environment.communityConfigPath;

    // fixed config path only
    if (!environment.allowConfigPathOverride) {
      return fallback;
    }

    // Dev and QAT only override from query param.
    const params = new URLSearchParams(window.location.search);
    const fromQuery = this.toLocalConfigPath(params.get('communityConfig'));
    if (fromQuery) {
      sessionStorage.setItem(DEV_CONFIG_KEY, fromQuery);
      return fromQuery;
    }

    // fallback to previously selected override.
    const fromSession = this.toLocalConfigPath(sessionStorage.getItem(DEV_CONFIG_KEY));
    return fromSession || fallback;
  }

  /**
   * Allows only local app-relative config paths.
   * Rejects absolute/protocol URLs and traversal attempts.
   */
  private toLocalConfigPath(candidate: string | null): string | null {
    if (!candidate) {
      return null;
    }

    const trimmed = candidate.trim();
    if (!trimmed) {
      return null;
    }

    // Reject protocol URLs and protocol-relative URLs.
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('//')) {
      return null;
    }

    // Keep path local and predictable.
    if (trimmed.includes('..') || trimmed.includes('\\')) {
      return null;
    }

    // Optionally constrain to config area.
    if (!(trimmed.startsWith('/config/') || trimmed.startsWith('./config/'))) {
      return null;
    }

    return trimmed;
  }
}

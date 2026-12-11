// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-16.

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '@/environments/environment';
import { ConfigService } from './config';

const validCommunityConfig = `
community:
  name: "Dev Community"
  language_code: "en"
  contact_email: "test@test.com"

storage:
  device_copy: optional

recording:
  min_clip_duration_ms: 200
  max_clip_duration_ms: 5000
  sampling_rate: 48000`;

describe('ConfigService', () => {
  let service: ConfigService;
  let originalFetch: typeof globalThis.fetch;
  let originalAllowConfigPathOverride: boolean;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ConfigService);
    originalFetch = globalThis.fetch;
    originalAllowConfigPathOverride = environment.allowConfigPathOverride;
    sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    environment.allowConfigPathOverride = originalAllowConfigPathOverride;
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('throws when getter are called before load()', () => {
    expect(() => service.getConfig()).toThrow(
      'Config not loaded. Ensure ConfigService.load() runs at app startup.',
    );
    expect(() => service.getAuthConfig()).toThrow(
      'Config not loaded. Ensure ConfigService.load() runs at app startup.',
    );
    expect(() => service.getStorageConfig()).toThrow(
      'Config not loaded. Ensure ConfigService.load() runs at app startup.',
    );
  });

  it('loads community config via fetch and exposes it through getConfig()', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(validCommunityConfig, { status: 200 }));

    await service.load();

    const config = service.getConfig();
    expect(config.community.languageCode).toBe('en');
  });

  it('loads authentication config via fetch and exposes it through getAuthConfig()', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(validCommunityConfig, { status: 200 }));

    await service.load();

    const config = service.getAuthConfig();
    expect(config.type).toBe('none');
  });

  it('loads storage config via fetch and exposes it through getStorageConfig()', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(validCommunityConfig, { status: 200 }));

    await service.load();

    const config = service.getStorageConfig();
    expect(config.deviceCopy).toBe('optional');
  });

  it('throws a detailed error when fetch fails', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('not found', { status: 404 }));

    await expect(service.load()).rejects.toThrow(/Failed to load config \(404\):/);
  });

  it('throws an Invalid YAML error when YAML is malformed', async () => {
    const malformedYaml = 'community:\n  languageCode: [unclosed';

    globalThis.fetch = vi.fn().mockResolvedValue(new Response(malformedYaml, { status: 200 }));

    await expect(service.load()).rejects.toThrow(/Invalid YAML in/);
  });

  it("reads the config relative to the page's <base href>, so the app can live under a path", async () => {
    const base = document.createElement('base');
    base.href = 'https://example.github.io/speech-recorder/';
    document.head.prepend(base);
    const fetchSpy = vi.fn().mockResolvedValue(new Response(validCommunityConfig, { status: 200 }));
    globalThis.fetch = fetchSpy;
    environment.allowConfigPathOverride = false;

    try {
      await service.load();
    } finally {
      base.remove();
    }

    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      'https://example.github.io/speech-recorder/config/community-config.yaml',
    );
  });

  it('resolves dev config path from query/session with local-only rules (table test)', async () => {
    const fallbackPath = 'config/community-config.yaml';

    const cases: Array<{
      name: string;
      overridesEnabled: boolean;
      queryValue: string | null;
      initialSessionValue: string | null;
      expectedFetchPath: string;
      expectedStoredPath: string | null;
    }> = [
      {
        name: 'uses valid query override and persists it',
        overridesEnabled: true,
        queryValue: '/config/community-config-mock.yaml',
        initialSessionValue: null,
        expectedFetchPath: '/config/community-config-mock.yaml',
        expectedStoredPath: '/config/community-config-mock.yaml',
      },
      {
        name: 'uses valid session when query is absent',
        overridesEnabled: true,
        queryValue: null,
        initialSessionValue: '/config/community-config-local.yaml',
        expectedFetchPath: '/config/community-config-local.yaml',
        expectedStoredPath: '/config/community-config-local.yaml',
      },
      {
        name: 'rejects https query and falls back to valid session',
        overridesEnabled: true,
        queryValue: 'https://evil.example/config.yaml',
        initialSessionValue: '/config/community-config-local.yaml',
        expectedFetchPath: '/config/community-config-local.yaml',
        expectedStoredPath: '/config/community-config-local.yaml',
      },
      {
        name: 'rejects protocol-relative query and falls back to fallback',
        overridesEnabled: true,
        queryValue: '//evil.example/config.yaml',
        initialSessionValue: null,
        expectedFetchPath: fallbackPath,
        expectedStoredPath: null,
      },
      {
        name: 'rejects traversal query and falls back to fallback',
        overridesEnabled: true,
        queryValue: '../config/community-config-local.yaml',
        initialSessionValue: null,
        expectedFetchPath: fallbackPath,
        expectedStoredPath: null,
      },
      {
        name: 'accepts local /config query',
        overridesEnabled: true,
        queryValue: '/config/community-config-local.yaml',
        initialSessionValue: null,
        expectedFetchPath: '/config/community-config-local.yaml',
        expectedStoredPath: '/config/community-config-local.yaml',
      },
      {
        name: 'rejects invalid session and uses fallback',
        overridesEnabled: true,
        queryValue: null,
        initialSessionValue: 'https://evil.example/config.yaml',
        expectedFetchPath: fallbackPath,
        expectedStoredPath: 'https://evil.example/config.yaml',
      },
      {
        name: 'overrides disabled ignores valid query and uses fallback',
        overridesEnabled: false,
        queryValue: '/config/community-config-mock.yaml',
        initialSessionValue: null,
        expectedFetchPath: fallbackPath,
        expectedStoredPath: null,
      },
      {
        name: 'overrides disabled ignores valid session and uses fallback',
        overridesEnabled: false,
        queryValue: null,
        initialSessionValue: '/config/community-config-local.yaml',
        expectedFetchPath: fallbackPath,
        expectedStoredPath: '/config/community-config-local.yaml',
      },
    ];

    for (const tc of cases) {
      sessionStorage.clear();
      if (tc.initialSessionValue !== null) {
        sessionStorage.setItem('speechrecorder.dev.communityConfigPath', tc.initialSessionValue);
      }

      const search = tc.queryValue ? `?communityConfig=${encodeURIComponent(tc.queryValue)}` : '';
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        search,
      } as Location);

      const fetchSpy = vi
        .fn()
        .mockResolvedValue(new Response(validCommunityConfig, { status: 200 }));
      globalThis.fetch = fetchSpy;

      environment.allowConfigPathOverride = tc.overridesEnabled;
      await service.load();

      expect(String(fetchSpy.mock.calls[0][0]), tc.name).toBe(
        new URL(tc.expectedFetchPath, document.baseURI).href,
      );
      expect(sessionStorage.getItem('speechrecorder.dev.communityConfigPath'), tc.name).toBe(
        tc.expectedStoredPath,
      );

      vi.restoreAllMocks();
    }
  });
});

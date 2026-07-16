// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-16.

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigService } from './config';

const validCommunityConfig = `
community:
  name: "Dev Community"
  language_code: "en"
  contact_email: "test@test.com"

backend:
  type: local

recording:
  target_clips_per_sentence: 1
  min_clip_duration_ms: 200
  max_clip_duration_ms: 5000
  sampling_rate: 48000`;

describe('ConfigService', () => {
  let service: ConfigService;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ConfigService);
    originalFetch = globalThis.fetch;
    sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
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
    expect(config.recording.targetClipsPerSentence).toBe(1);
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
    expect(config.backend.type).toBe('local');
    expect(config.localBackup).toBe(false);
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

  it('uses query param override in dev mode and persists it to sessionStorage', async () => {
    const overridePath = '/config/community-config-mock.yaml';
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      search: `?communityConfig=${encodeURIComponent(overridePath)}`,
    } as Location);

    const yaml = validCommunityConfig.replace('en', 'xyz');

    const fetchSpy = vi.fn().mockResolvedValue(new Response(yaml, { status: 200 }));
    globalThis.fetch = fetchSpy;

    await service.load();

    expect(fetchSpy).toHaveBeenCalledWith(overridePath);
    expect(sessionStorage.getItem('speechrecorder.dev.communityConfigPath')).toBe(overridePath);
  });

  it('uses previously selected session override when no query param is present', async () => {
    const sessionPath = '/config/community-config-local.yaml';
    sessionStorage.setItem('speechrecorder.dev.communityConfigPath', sessionPath);
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      search: '',
    } as Location);

    const yaml = validCommunityConfig.replace('en', 'xyz');

    const fetchSpy = vi.fn().mockResolvedValue(new Response(yaml, { status: 200 }));
    globalThis.fetch = fetchSpy;

    await service.load();

    expect(fetchSpy).toHaveBeenCalledWith(sessionPath);
  });
});

import { TestBed } from '@angular/core/testing';

import { ConfigService } from './config';

describe('ConfigService', () => {
  let service: ConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ConfigService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('returns a community config with recording rules', () => {
    const config = service.getConfig();
    expect(config.community.languageCode).toBe('xyz');
    expect(config.recording.targetClipsPerSentence).toBeGreaterThan(0);
  });
});

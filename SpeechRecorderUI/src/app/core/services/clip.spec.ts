import { TestBed } from '@angular/core/testing';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';

import { STORAGE_ADAPTOR } from '../storage/storage-adaptor.token';
import { ClipService } from './clip';

function makeClip(overrides: Partial<Parameters<ClipService['saveRecording']>[0]> = {}) {
  return {
    clipId: 'clip-1',
    sentenceId: 'sent-001',
    speakerId: 'speaker-1',
    audioData: new Blob(),
    durationMs: 2000,
    sampleRate: 48000,
    recordedAt: new Date(),
    ...overrides,
  };
}

describe('ClipService', () => {
  let service: ClipService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: STORAGE_ADAPTOR, useValue: new MemoryStorageAdaptor() }],
    });
    service = TestBed.inject(ClipService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it.skip('tracks sentences a speaker has recorded', async () => {
    await service.saveRecording(makeClip());
    expect(service.seenSentenceIds('speaker-1').has('sent-001')).toBe(true);
  });

  it.skip('tracks sentences a speaker has skipped', async () => {
    await service.skipSentence({
      sentenceId: 'sent-002',
      speakerId: 'speaker-1',
      reason: 'too fast',
      skippedAt: new Date(),
    });
    expect(service.seenSentenceIds('speaker-1').has('sent-002')).toBe(true);
  });
});

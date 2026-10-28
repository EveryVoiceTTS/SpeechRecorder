import { TestBed } from '@angular/core/testing';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';

import { STORAGE_ADAPTOR } from '../storage/storage-adaptor.token';
import { ClipService } from './clip';

function makeClip(overrides: Partial<Parameters<ClipService['saveRecording']>[0]> = {}) {
  return {
    clipId: 'clip-1',
    promptId: 'prompt-001',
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

  it.skip('tracks prompts a speaker has recorded', async () => {
    await service.saveRecording(makeClip());
    expect(service.seenPromptIds('speaker-1').has('prompt-001')).toBe(true);
  });

  it.skip('tracks prompts a speaker has skipped', async () => {
    await service.skipPrompt({
      promptId: 'prompt-002',
      speakerId: 'speaker-1',
      reason: 'too fast',
      skippedAt: new Date(),
    });
    expect(service.seenPromptIds('speaker-1').has('prompt-002')).toBe(true);
  });
});

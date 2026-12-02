import { TestBed } from '@angular/core/testing';
import {
  ClipRecord,
  MemoryStorageAdaptor,
  StorageAdaptor,
  UploadProgressCallback,
} from '@speech-recorder/storage-adaptor';
import { vi } from 'vitest';

import { provideTestConfigService } from '../../../testing/config-service.testing';
import { RecordedTake } from '../models/clip';
import { STORAGE_ADAPTOR } from '../storage/storage-adaptor.token';
import { ClipService } from './clip';

function makeTake(clipId: string, promptId: number): RecordedTake {
  return {
    prompt: {
      id: promptId,
      text: 'The sun rises over the mountains.',
      secondaryText: null,
      languageId: 'xyz',
      datasetId: 'dataset-alpha',
      categoryId: null,
      externalId: null,
      previouslyRecorded: false,
    },
    clipId,
    audio: new Blob(),
    durationMs: 2000.4,
    sampleRate: 48000,
    recordedAt: new Date(),
  };
}

// Without Supabase configured, ClipService only writes to the storage adaptor.
// TODO: expand tests to cover the Supabase inserts with a mocked client.
describe('ClipService', () => {
  let service: ClipService;
  let storage: MemoryStorageAdaptor;

  beforeEach(() => {
    storage = new MemoryStorageAdaptor();
    TestBed.configureTestingModule({
      providers: [provideTestConfigService(), { provide: STORAGE_ADAPTOR, useValue: storage }],
    });
    service = TestBed.inject(ClipService);
  });

  it('saves every take in a batch to storage', async () => {
    await service.submitRecordings('speaker-1', [makeTake('clip-1', 1), makeTake('clip-2', 2)]);

    expect(storage.recordings.size).toBe(2);
    const saved = storage.recordings.get('clip-1');
    expect(saved?.promptId).toBe('1');
    expect(saved?.speakerId).toBe('speaker-1');
    expect(saved?.durationMs).toBe(2000);
  });

  it('remembers why the last batch failed, until a batch saves', async () => {
    const batchSave = vi
      .spyOn(storage, 'batchSaveRecordings')
      .mockRejectedValueOnce(new Error('Failed to fetch'));

    await expect(service.submitRecordings('speaker-1', [makeTake('clip-1', 1)])).rejects.toThrow(
      'Failed to fetch',
    );
    expect(service.lastSaveError()).toBe('Failed to fetch');

    batchSave.mockRestore();
    await service.submitRecordings('speaker-1', [makeTake('clip-1', 1)]);
    expect(service.lastSaveError()).toBeNull();
  });

  it('shows upload progress while a batch is saving, and clears it after', async () => {
    const seen: unknown[] = [];
    vi.spyOn(storage as StorageAdaptor, 'batchSaveRecordings').mockImplementation(
      async (_clips: ClipRecord[], onProgress?: UploadProgressCallback) => {
        onProgress?.(1, 2);
        seen.push(service.uploadProgress());
      },
    );

    await service.submitRecordings('speaker-1', [makeTake('clip-1', 1), makeTake('clip-2', 2)]);

    expect(seen).toEqual([{ saved: 1, total: 2 }]);
    expect(service.uploadProgress()).toBeNull();
  });

  it('accepts a skip without Supabase', async () => {
    await expect(service.skipPrompt(1, 'typo')).resolves.toBeUndefined();
  });
});

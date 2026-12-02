import { TestBed } from '@angular/core/testing';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';

import { ConfigService } from '../services/config';
import { provideStorageAdaptor } from './provide-storage-adaptor';
import { STORAGE_ADAPTOR } from './storage-adaptor.token';
import { UnavailableStorageAdaptor } from './unavailable-storage-adaptor';

function adaptorFor(backend: object, authType = 'none') {
  TestBed.configureTestingModule({
    providers: [
      provideStorageAdaptor(),
      {
        provide: ConfigService,
        useValue: {
          getStorageConfig: () => ({ localBackup: false, backend }),
          getAuthConfig: () => ({ type: authType }),
        },
      },
    ],
  });
  return TestBed.inject(STORAGE_ADAPTOR);
}

describe('provideStorageAdaptor', () => {
  it('reports Google Drive as unavailable instead of discarding recordings', async () => {
    const adaptor = adaptorFor({ type: 'google_drive', rootFolderId: 'x' });

    expect(adaptor).toBeInstanceOf(UnavailableStorageAdaptor);
    expect(await adaptor.healthCheck()).toEqual({
      ok: false,
      message: 'Google Drive storage is not available yet',
    });
    await expect(adaptor.batchSaveRecordings([])).rejects.toThrow('not available yet');
  });

  it('warns when Supabase is combined with the memory backend', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const adaptor = adaptorFor({ type: 'memory' }, 'supabase');

    expect(adaptor).toBeInstanceOf(MemoryStorageAdaptor);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

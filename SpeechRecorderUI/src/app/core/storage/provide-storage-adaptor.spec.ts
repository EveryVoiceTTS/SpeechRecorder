import { TestBed } from '@angular/core/testing';
import {
  BrokerStorageAdaptor,
  type ClipRecord,
  MemoryStorageAdaptor,
  type StorageAdaptor,
} from '@speech-recorder/storage-adaptor';
import { SupabaseClient } from '@supabase/supabase-js';

import { ConfigService } from '../services/config';
import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';
import { DeviceCopyStorageAdaptor } from './device-copy-storage-adaptor';
import { provideStorageAdaptor } from './provide-storage-adaptor';
import { STORAGE_ADAPTOR } from './storage-adaptor.token';

/** The adaptor the app would save through, given the sign-in type. */
function remoteFor(authType: 'none' | 'supabase'): StorageAdaptor {
  TestBed.configureTestingModule({
    providers: [
      provideStorageAdaptor(),
      {
        provide: ConfigService,
        useValue: {
          getStorageConfig: () => ({ deviceCopy: 'off' }),
          getAuthConfig: () => ({ type: authType }),
        },
      },
      { provide: SUPABASE_CLIENT, useValue: {} as SupabaseClient },
    ],
  });
  const adaptor = TestBed.inject(STORAGE_ADAPTOR);
  expect(adaptor).toBeInstanceOf(DeviceCopyStorageAdaptor);
  return (adaptor as unknown as { remote: StorageAdaptor }).remote;
}

describe('provideStorageAdaptor', () => {
  it('saves through the storage broker with Supabase sign-in', () => {
    expect(remoteFor('supabase')).toBeInstanceOf(BrokerStorageAdaptor);
  });

  it('keeps recordings in memory without Supabase (development)', () => {
    expect(remoteFor('none')).toBeInstanceOf(MemoryStorageAdaptor);
  });
});

describe('DeviceCopyStorageAdaptor', () => {
  const clip = { clipId: 'c1' } as ClipRecord;

  it('saves only to the remote storage while the device copy is off', async () => {
    const remote = new MemoryStorageAdaptor();
    const adaptor = new DeviceCopyStorageAdaptor(remote, () => false);

    await adaptor.batchSaveRecordings([clip]);

    expect(remote.recordings.get('c1')).toBe(clip);
  });

  it('reports the remote storage health', async () => {
    const remote = new MemoryStorageAdaptor();
    vi.spyOn(remote, 'healthCheck').mockResolvedValue({ ok: false, message: 'offline' });

    expect(await new DeviceCopyStorageAdaptor(remote, () => true).healthCheck()).toEqual({
      ok: false,
      message: 'offline',
    });
  });
});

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
import { DeviceCopyStorageAdaptor, SavedOnDeviceOnlyError } from './device-copy-storage-adaptor';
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

  it('passes exports on to the remote storage', async () => {
    const result = { folder: 'exports/x', clipCount: 1, files: [] };
    const exportDataset = vi.fn().mockResolvedValue(result);
    const remote = { exportDataset } as unknown as StorageAdaptor;
    const adaptor = new DeviceCopyStorageAdaptor(remote, () => false);

    expect(await adaptor.exportDataset({ statuses: ['valid'] })).toBe(result);
    expect(exportDataset).toHaveBeenCalledWith({ statuses: ['valid'] });
  });

  describe('with the device copy on', () => {
    function adaptorWith(remoteFails: boolean, deviceFails: boolean) {
      const remote = new MemoryStorageAdaptor();
      if (remoteFails) {
        vi.spyOn(remote, 'batchSaveRecordings').mockRejectedValue(new Error('broker down'));
      }
      const report = vi.fn();
      const adaptor = new DeviceCopyStorageAdaptor(remote, () => true, report);
      const device = (adaptor as unknown as { device: StorageAdaptor }).device;
      const deviceSave = vi.spyOn(device, 'batchSaveRecordings');
      if (deviceFails) {
        deviceSave.mockRejectedValue(new Error('no folder'));
      } else {
        deviceSave.mockResolvedValue();
      }
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      return { adaptor, remote, deviceSave, report };
    }

    it('saves to the device and the remote storage', async () => {
      const { adaptor, remote, deviceSave } = adaptorWith(false, false);

      await adaptor.batchSaveRecordings([clip]);

      expect(deviceSave).toHaveBeenCalledWith([clip]);
      expect(remote.recordings.get('c1')).toBe(clip);
    });

    it('fails, saying the copy is on the device, when only the upload fails', async () => {
      const { adaptor } = adaptorWith(true, false);

      const failure = adaptor.batchSaveRecordings([clip]);

      await expect(failure).rejects.toBeInstanceOf(SavedOnDeviceOnlyError);
      await expect(failure).rejects.toThrow('saved on this computer');
    });

    it('reports the upload error as is when the device copy failed too', async () => {
      const { adaptor } = adaptorWith(true, true);

      await expect(adaptor.batchSaveRecordings([clip])).rejects.toThrow('broker down');
    });

    it('starts the upload without waiting for the device copy', async () => {
      const { adaptor, remote, deviceSave } = adaptorWith(false, false);
      deviceSave.mockReturnValue(new Promise(() => undefined)); // never finishes
      const upload = vi.spyOn(remote, 'batchSaveRecordings');

      void adaptor.batchSaveRecordings([clip]);

      expect(upload).toHaveBeenCalled();
    });

    it('still succeeds when only the device copy fails, and reports why', async () => {
      const { adaptor, remote, report } = adaptorWith(false, true);

      await adaptor.batchSaveRecordings([clip]);

      expect(remote.recordings.get('c1')).toBe(clip);
      expect(report).toHaveBeenCalledWith(new Error('no folder'));
    });

    it('reports no failure when the device copy works', async () => {
      const { adaptor, report } = adaptorWith(false, false);

      await adaptor.batchSaveRecordings([clip]);

      expect(report).toHaveBeenCalledWith(null);
    });
  });
});

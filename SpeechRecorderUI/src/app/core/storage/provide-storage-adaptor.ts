import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import {
  BrokerStorageAdaptor,
  MemoryStorageAdaptor,
  StorageAdaptor,
} from '@speech-recorder/storage-adaptor';

import { environment } from '@/environments/environment';
import { ConfigService } from '../services/config';
import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';
import { DeviceCopyService } from './device-copy';
import { DeviceCopyStorageAdaptor } from './device-copy-storage-adaptor';
import { STORAGE_ADAPTOR } from './storage-adaptor.token';

/**
 * Provides the storage adaptor recordings are saved through (decided
 * 2026-12-02, ADR-001 amendment):
 * - With Supabase sign-in, the storage broker Edge Function. Which backend sits
 *   behind it is set in the broker's secrets, never in the public config.
 * - Without it (development), memory: recordings are gone on reload.
 * Either way, a copy can also go to this device (`storage.device_copy`).
 */
export function provideStorageAdaptor(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: STORAGE_ADAPTOR,
      useFactory: (): StorageAdaptor => {
        const remote =
          inject(ConfigService).getAuthConfig().type === 'supabase'
            ? new BrokerStorageAdaptor(inject(SUPABASE_CLIENT))
            : new MemoryStorageAdaptor(!environment.production);

        const deviceCopy = inject(DeviceCopyService);
        return new DeviceCopyStorageAdaptor(remote, deviceCopy.active, (error) =>
          deviceCopy.reportResult(error),
        );
      },
    },
  ]);
}

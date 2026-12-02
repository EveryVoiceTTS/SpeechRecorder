import { EnvironmentProviders, makeEnvironmentProviders, inject } from '@angular/core';
import { ConfigService } from '../services/config';

import { STORAGE_ADAPTOR } from './storage-adaptor.token';
import { UnavailableStorageAdaptor } from './unavailable-storage-adaptor';
import {
  LocalStorageAdaptor,
  MemoryStorageAdaptor,
  newS3Client,
  S3StorageAdaptor,
  StorageAdaptor,
  TeeStorageAdaptor,
  WebDAVStorageAdaptor,
} from '@speech-recorder/storage-adaptor';
import { environment } from '@/environments/environment';

/**
 * Provides the active storage adaptor for clip persistence.
 */
export function provideStorageAdaptor(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: STORAGE_ADAPTOR,
      useFactory: (): StorageAdaptor => {
        const config = inject(ConfigService);
        const storageConfig = config.getStorageConfig();
        const backendType = storageConfig.backend.type;
        switch (backendType) {
          case 'google_drive':
            // TODO: Google Drive will go through the storage broker Edge Function,
            // with a token the coordinator connects once (status.md §3). Until then,
            // fail visibly rather than discarding recordings.
            return new UnavailableStorageAdaptor('Google Drive storage is not available yet');

          case 'local':
            return new LocalStorageAdaptor();

          case 'memory':
            if (config.getAuthConfig().type === 'supabase') {
              // QUESTION: should production builds refuse this combination outright?
              // Assumed a warning is enough, since it's handy for trying the UI.
              console.warn(
                'Storage backend is "memory": recordings are discarded on reload, ' +
                  'but their clip records are still saved to Supabase.',
              );
            }
            return new MemoryStorageAdaptor(!environment.production);

          case 's3':
            const s3Client = newS3Client(storageConfig.backend);
            const s3Storage = new S3StorageAdaptor(
              s3Client,
              storageConfig.backend.bucket,
              storageConfig.backend.prefix,
            );

            return storageConfig.localBackup
              ? new TeeStorageAdaptor(new LocalStorageAdaptor(), s3Storage)
              : s3Storage;

          case 'webdav': {
            const webDAVStorage = new WebDAVStorageAdaptor(
              storageConfig.backend,
              // Debug logs include clip metadata, so keep them out of production.
              !environment.production,
            );
            return storageConfig.localBackup
              ? new TeeStorageAdaptor(new LocalStorageAdaptor(), webDAVStorage)
              : webDAVStorage;
          }
          default: {
            const exhaustiveCheck: never = backendType;
            throw new Error(`Unhandled backend type: ${exhaustiveCheck}`);
          }
        }
      },
    },
  ]);
}

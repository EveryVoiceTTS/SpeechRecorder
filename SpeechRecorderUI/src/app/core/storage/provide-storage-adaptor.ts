import { EnvironmentProviders, makeEnvironmentProviders, inject } from '@angular/core';
import { ConfigService } from '../services/config';

import { STORAGE_ADAPTOR } from './storage-adaptor.token';
import {
  LocalStorageAdaptor,
  MemoryStorageAdaptor,
  newS3Client,
  S3StorageAdaptor,
  StorageAdaptor,
  TeeStorageAdaptor,
  GoogleDriveStorageAdaptor,
  WebDAVStorageAdaptor,
  type GoogleDriveConfig,
  type GoogleAuthServiceConfig,
  type WebDAVConfig,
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
        const storageConfig = inject(ConfigService).getStorageConfig();
        const backendType = storageConfig.backend.type;
        switch (backendType) {
          case 'google_drive':
            // TODO - replace with appropriate service
            return new MemoryStorageAdaptor(!environment.production);

          case 'local':
            return new LocalStorageAdaptor();

          case 'memory':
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
              storageConfig.backend as WebDAVConfig,
              true,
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

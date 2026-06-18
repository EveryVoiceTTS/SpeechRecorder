import {
  newS3Client,
  S3StorageAdaptor,
  LocalStorageAdaptor,
  MemoryStorageAdaptor,
  TeeStorageAdaptor,
  type CommunityConfig,
  type S3Config,
  type StorageAdaptor,
} from "@speech-recorder/storage-adaptor";
import { useEffect, useState } from "react";

export interface UseStorageResult {
  storage: StorageAdaptor | null;
}

/**
 * Creates the appropriate backend storage service, based on the
 * contents of configuration file.
 *
 * @param config - instance of the community configuration
 */
export function useStorage(config: CommunityConfig | null): UseStorageResult {
  const [storage, setStorage] = useState<StorageAdaptor | null>(null);

  useEffect(() => {
    if (!config) {
      setStorage(null);
      return;
    }

    switch (config.backend) {
      case "s3":
        const s3Config = config.backendConfig as S3Config;
        const s3Client = newS3Client(s3Config);
        const s3Storage = new S3StorageAdaptor(
          s3Client,
          s3Config.bucket,
          s3Config.prefix,
        );

        setStorage(
          config.localBackup
            ? new TeeStorageAdaptor(new LocalStorageAdaptor(), s3Storage)
            : s3Storage,
        );
        break;

      case "google_drive":
        console.warn("todo: implement google drive storage integration");
        break;

      case "nextcloud":
        console.warn("todo: implement nextcloud storage integration");
        break;

      case "local":
        setStorage(new LocalStorageAdaptor());
        break;

      case "memory":
        setStorage(new MemoryStorageAdaptor());
        break;
    }
  }, [config]);

  return { storage };
}

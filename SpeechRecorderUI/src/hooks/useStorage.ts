import {
  newS3Client,
  S3StorageAdaptor,
  LocalStorageAdaptor,
  MemoryStorageAdaptor,
  TeeStorageAdaptor,
  GoogleDriveStorageAdaptor,
  type CommunityConfig,
  type StorageAdaptor,
  type GoogleDriveConfig,
  type GoogleAuthServiceConfig,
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
    const backendType = config.backend.type;
    switch (backendType) {
      case "s3": {
        const s3Client = newS3Client(config.backend);
        const s3Storage = new S3StorageAdaptor(
          s3Client,
          config.backend.bucket,
          config.backend.prefix,
        );

        setStorage(
          config.localBackup
            ? new TeeStorageAdaptor(new LocalStorageAdaptor(), s3Storage)
            : s3Storage,
        );
        break;
      }
      case "google_drive": {
        const initGoogleDrive = async () => {
          const gDriveConfig: GoogleDriveConfig =
            config?.backend as GoogleDriveConfig;
          const gAuthConfig: GoogleAuthServiceConfig =
            config?.authentication as GoogleAuthServiceConfig;

          if (gDriveConfig && gAuthConfig) {
            const googleStorage = new GoogleDriveStorageAdaptor(
              gDriveConfig,
              gAuthConfig,
              //window.location.hostname.includes("localhost"),
            );
            //wait for authentication to be completed
            const checkStatus = (resolve: () => void) => {
              if (googleStorage.status === "ready") {
                resolve();
                return;
              }
              setTimeout(() => checkStatus(resolve), 800);
            };
            const waitForReady = (): Promise<void> =>
              new Promise((resolve) => checkStatus(resolve));
            await waitForReady();
            setStorage(
              config?.localBackup
                ? new TeeStorageAdaptor(
                    new LocalStorageAdaptor(),
                    googleStorage,
                  )
                : googleStorage,
            );
          } else {
            console.error(
              gDriveConfig == undefined
                ? "Missing Drive Config"
                : "Drive Config: ok",
            );
            console.error(
              gAuthConfig == undefined
                ? "Missing Auth Config"
                : "Auth Config: ok",
            );
          }
        };
        initGoogleDrive();

        break;
      }

      case "local":
        setStorage(new LocalStorageAdaptor());
        break;

      case "memory":
        setStorage(new MemoryStorageAdaptor());
        break;

      default: {
        const exhaustiveCheck: never = backendType;
        throw new Error(`Unhandled backend type: ${exhaustiveCheck}`);
      }
    }
  }, [config]);

  return { storage };
}

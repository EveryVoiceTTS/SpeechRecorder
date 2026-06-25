import {
  newS3Client,
  S3StorageAdaptor,
  LocalStorageAdaptor,
  MemoryStorageAdaptor,
  TeeStorageAdaptor,
  GoogleDriveStorageAdaptor,
  GoogleDriveClient,
  type CommunityConfig,
  type StorageAdaptor,
  type GoogleDriveConfig,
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
      case "s3":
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

      case "google_drive":
        async function initGoogleDrive() {
          const gDriveConfig: GoogleDriveConfig =
            config?.backendConfig as GoogleDriveConfig;
          let token: string = "";
          if (gDriveConfig) {
            const gClient = new GoogleDriveClient(gDriveConfig);
            if (!window.location.href.includes("token")) {
              console.log("login required");
              token = await gClient.oauthSignIn();
              console.log("login completed");
            } else token = gClient.getTokens();
            console.log("token retrieved", token !== "");
          }

          setStorage(new GoogleDriveStorageAdaptor(gDriveConfig, token, true));
        }
        initGoogleDrive();

        break;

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

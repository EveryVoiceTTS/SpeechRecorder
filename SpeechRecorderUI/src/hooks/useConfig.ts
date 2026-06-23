import { useState, useEffect } from "react";

import {
  parseCommunityConfig,
  type CommunityConfig,
} from "@speech-recorder/storage-adaptor";

export interface UseConfigResult {
  communityConfig: CommunityConfig | null;
  isLoading: boolean;
  error: string | null;
}

/**
 * Reads and parses the community configuration file from the HTTP server.
 *
 * @param configPath - path to configuration file
 */
export function useConfig(
  configPath: string = "/config/community-config.yaml",
): UseConfigResult {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [communityConfig, setCommunityConfig] =
    useState<CommunityConfig | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    async function fetchConfiguration() {
      try {
        setError(null);

        // Fetch and parse YAML data
        const response = await fetch(configPath);
        const yamlText = await response.text();
        const parseConfig = parseCommunityConfig(yamlText);

        if (!isMounted) return;
        setIsLoading(false);
        parseConfig.match(setCommunityConfig, () => {
          setCommunityConfig(null);
          throw new Error("error: could not read the community config file");
        });
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load configuration file",
          );
          setIsLoading(false);
        }
      }
    }

    fetchConfiguration();

    return () => {
      isMounted = false;
    };
  }, [configPath]);

  return { communityConfig, isLoading, error };
}

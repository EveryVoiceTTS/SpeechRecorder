import { useState, useEffect } from "react";

import {
  parseCommunityConfig,
  type CommunityConfig,
} from "@speech-recorder/storage-adaptor";

export interface UseConfigResult {
  communityConfig: CommunityConfig | null;
  isLoading: boolean;
  errors: string[] | null;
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
  const [errors, setErrors] = useState<string[] | null>(null);
  const [communityConfig, setCommunityConfig] =
    useState<CommunityConfig | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    async function fetchConfiguration() {
      try {
        setErrors(null);

        // Fetch and parse YAML data
        const response = await fetch(configPath);
        const yamlText = await response.text();
        const parseConfig = parseCommunityConfig(yamlText);

        if (!isMounted) return;
        setIsLoading(false);
        parseConfig.match(setCommunityConfig, (err) => {
          setCommunityConfig(null);
          if (err.source === "yaml") {
            setErrors([err.message]);
          } else {
            setErrors(err.errors.map((e) => `${e.field}: ${e.message}`));
          }
        });
      } catch (err) {
        if (isMounted) {
          setErrors([
            err instanceof Error
              ? err.message
              : "Failed to load configuration file",
          ]);
          setIsLoading(false);
        }
      }
    }

    fetchConfiguration();

    return () => {
      isMounted = false;
    };
  }, [configPath]);

  return { communityConfig, isLoading, errors };
}

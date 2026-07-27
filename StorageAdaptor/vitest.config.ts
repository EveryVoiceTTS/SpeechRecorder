import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",

    maxWorkers: 6, // Force a maximum of 6 workers

    pool: "forks",
  },
});

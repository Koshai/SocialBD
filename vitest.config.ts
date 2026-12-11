import path from "node:path";
import { pathToFileURL } from "node:url";

import { defineConfig } from "vitest/config";

const preload = pathToFileURL(path.resolve("tests/harness/acceptance-preload.mjs")).href;

export default defineConfig({
  esbuild: {
    jsx: "automatic",
  },
  resolve: {
    alias: {
      "@": path.resolve("apps/web/src"),
    },
  },
  envDir: path.resolve("tests/harness/empty-env"),
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
    fileParallelism: false,
    pool: "forks",
    poolOptions: {
      forks: {
        execArgv: ["--import", preload],
      },
    },
  },
});

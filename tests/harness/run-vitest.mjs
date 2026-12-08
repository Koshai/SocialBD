import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { acceptanceEnv } from "./acceptance-env.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const preload = pathToFileURL(path.join(root, "tests/harness/acceptance-preload.mjs")).href;
const cli = path.join(root, "node_modules/vitest/dist/cli.js");
process.env.CS01_PARENT_SENTINEL = "parent-only";
const env = acceptanceEnv();

const result = spawnSync(process.execPath, ["--import", preload, cli, ...process.argv.slice(2)], {
  cwd: root,
  env,
  stdio: "inherit",
});

process.exit(result.status ?? 1);

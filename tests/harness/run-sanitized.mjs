import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { acceptanceEnv } from "./acceptance-env.mjs";

const env = acceptanceEnv();
const command = process.argv[2];
const preload = pathToFileURL(path.resolve("tests/harness/acceptance-preload.mjs")).href;

if (command === "probe") {
  const child = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", "process.stdout.write(process.env.CS01_SENTINEL_SHOULD_NOT_LEAK ? 'leak' : 'clean')"],
    { env },
  );
  if (child.stdout.toString() !== "clean" || child.status !== 0) process.exit(1);
  process.exit(0);
}

if (command === "typecheck") {
  const result = spawnSync("pnpm", ["exec", "turbo", "typecheck", "--force"], {
    env,
    stdio: "inherit",
    shell: true,
  });
  process.exit(result.status ?? 1);
}

if (command === "build") {
  const packages = spawnSync(
    "pnpm",
    ["exec", "turbo", "build", "--force", "--filter=@socialbd/db", "--filter=@socialbd/worker"],
    { env, stdio: "inherit", shell: true },
  );
  if (packages.status !== 0) process.exit(packages.status ?? 1);
  const web = spawnSync(
    process.execPath,
    ["--import", preload, "./node_modules/next/dist/bin/next", "build"],
    { cwd: "apps/web", env: { ...env, CS01_PRELOAD_DOTENV_ONLY: "1" }, stdio: "inherit" },
  );
  process.exit(web.status ?? 1);
}

throw new Error("Use probe, typecheck, or build.");

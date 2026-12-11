import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { acceptanceEnv, agentsAcceptanceEnv, assertAgentsAcceptanceEnv, AGENTS_ACCEPTANCE_DIST } from "./acceptance-env.mjs";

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

if (command === "build" || command === "build-agents") {
  const buildingAgents = command === "build-agents";
  const buildEnv = buildingAgents ? agentsAcceptanceEnv() : env;
  if (buildingAgents) assertAgentsAcceptanceEnv(buildEnv);
  else if (buildEnv.QUEUEORA_ACCEPTANCE_WEB_DIST === AGENTS_ACCEPTANCE_DIST || buildEnv.NEXT_PUBLIC_AGENTS_ENABLED === "true") {
    throw new Error("Ordinary acceptance build received the agents configuration.");
  }
  const packages = spawnSync(
    "pnpm",
    ["exec", "turbo", "build", "--force", "--filter=@socialbd/db", "--filter=@socialbd/worker"],
    { env: buildEnv, stdio: "inherit", shell: true },
  );
  if (packages.status !== 0) process.exit(packages.status ?? 1);
  const distDir = buildingAgents ? AGENTS_ACCEPTANCE_DIST : ".next";
  fs.rmSync(path.resolve("apps/web", distDir), { recursive: true, force: true });
  const web = spawnSync(
    process.execPath,
    ["--import", preload, "./node_modules/next/dist/bin/next", "build"],
    { cwd: "apps/web", env: { ...buildEnv, CS01_PRELOAD_DOTENV_ONLY: "1" }, stdio: "inherit" },
  );
  if (web.status !== 0) process.exit(web.status ?? 1);
  const buildId = fs.readFileSync(path.resolve("apps/web", distDir, "BUILD_ID"), "utf8").trim();
  if (!buildId) process.exit(1);
  process.stdout.write(`WEB_BUILD_ID ${buildId}\n`);
  process.exit(0);
}

throw new Error("Use probe, typecheck, build, or build-agents.");

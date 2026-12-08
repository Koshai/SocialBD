import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";

import {
  ACCEPTANCE_LABEL,
  PG_CONTAINER,
  VALKEY_CONTAINER,
  acceptanceEnv,
  assertAcceptanceEnv,
} from "./acceptance-env.mjs";

const env = acceptanceEnv();
assertAcceptanceEnv(env);

function docker(args) {
  return execFileSync("docker", args, { encoding: "utf8" });
}

function inspect(name) {
  const raw = docker(["inspect", name]);
  return JSON.parse(raw)[0];
}

function assertOwned(name, hostPort, containerPort, image) {
  let info;
  try {
    info = inspect(name);
  } catch {
    throw new Error(`Refusing destructive action: ${name} is not present.`);
  }
  if (info.Config?.Labels?.["queueora.acceptance"] !== ACCEPTANCE_LABEL) {
    throw new Error(`Refusing destructive action: ${name} lacks the acceptance label.`);
  }
  const binding = info.HostConfig?.PortBindings?.[`${containerPort}/tcp`]?.[0];
  if (binding?.HostPort !== String(hostPort) || (binding?.HostIp && binding.HostIp !== "127.0.0.1")) {
    throw new Error(`Refusing destructive action: ${name} is not bound to 127.0.0.1:${hostPort}.`);
  }
  if (info.Config?.Image !== image) {
    throw new Error(`Refusing destructive action: ${name} image is unexpected.`);
  }
}

function ensureContainer(name, port, image, extra) {
  let present = true;
  try {
    inspect(name);
  } catch {
    present = false;
  }
  if (present) {
    assertOwned(name, port, name === PG_CONTAINER ? 5432 : 6379, image);
    return;
  }
  docker([
    "run",
    "-d",
    "--name",
    name,
    "--label",
    `queueora.acceptance=${ACCEPTANCE_LABEL}`,
    "-p",
    `127.0.0.1:${port}:${port === 5436 ? 5432 : 6379}`,
    ...extra,
    image,
  ]);
  assertOwned(name, port, name === PG_CONTAINER ? 5432 : 6379, image);
}

function waitForPostgres() {
  for (let i = 0; i < 30; i += 1) {
    try {
      docker(["exec", PG_CONTAINER, "pg_isready", "-U", "postgres"]);
      return;
    } catch {
      execFileSync("powershell", ["-Command", "Start-Sleep -Seconds 1"]);
    }
  }
  throw new Error("Disposable Postgres did not become ready.");
}

function recreateDatabase() {
  assertOwned(PG_CONTAINER, 5436, 5432, "postgres:16-alpine");
  docker([
    "exec",
    PG_CONTAINER,
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-c",
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'queueora_cs01' AND pid <> pg_backend_pid();",
  ]);
  docker([
    "exec",
    PG_CONTAINER,
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-c",
    "DROP DATABASE IF EXISTS queueora_cs01;",
  ]);
  docker([
    "exec",
    PG_CONTAINER,
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-c",
    "CREATE DATABASE queueora_cs01;",
  ]);
}

function flushValkey() {
  assertOwned(VALKEY_CONTAINER, 6381, 6379, "valkey/valkey:8-alpine");
  docker(["exec", VALKEY_CONTAINER, "valkey-cli", "FLUSHALL"]);
}

function resetMedia() {
  const root = env.MEDIA_STORAGE_PATH;
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
}

function migrateAndSeed() {
  execFileSync(process.execPath, ["--import", "./tests/harness/acceptance-preload.mjs", "packages/db/scripts/migrate-all.mjs"], {
    env,
    stdio: "inherit",
  });
  execFileSync(process.execPath, ["--import", "./tests/harness/acceptance-preload.mjs", "tests/harness/seed-cs01.mjs"], {
    env,
    stdio: "inherit",
  });
}

const command = process.argv[2];

if (command === "setup" || command === "reset") {
  ensureContainer(PG_CONTAINER, 5436, "postgres:16-alpine", ["-e", "POSTGRES_PASSWORD=postgres", "-e", "POSTGRES_DB=postgres"]);
  ensureContainer(VALKEY_CONTAINER, 6381, "valkey/valkey:8-alpine", []);
  waitForPostgres();
  recreateDatabase();
  flushValkey();
  resetMedia();
  migrateAndSeed();
  console.log(`Acceptance environment ${command} complete for label ${ACCEPTANCE_LABEL}.`);
} else if (command === "teardown") {
  for (const [name, hostPort, containerPort, image] of [
    [PG_CONTAINER, 5436, 5432, "postgres:16-alpine"],
    [VALKEY_CONTAINER, 6381, 6379, "valkey/valkey:8-alpine"],
  ]) {
    assertOwned(name, hostPort, containerPort, image);
    docker(["rm", "-f", name]);
  }
  resetMedia();
  console.log("Acceptance containers removed.");
} else {
  throw new Error("Use setup, reset, or teardown.");
}

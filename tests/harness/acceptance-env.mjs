import path from "node:path";
import { realpathSync } from "node:fs";

export const ACCEPTANCE_LABEL = "cs01b-r1";
export const PG_CONTAINER = "queueora-cs01-pg";
export const VALKEY_CONTAINER = "queueora-cs01-valkey";
export const APP_PORT = 3011;
export const SYNTHETIC_OPENAI_KEY = "cs01-synthetic-openai-key";

const mediaRoot = path.resolve("storage/queueora-cs01-media");

export const AGENTS_ACCEPTANCE_DIST = ".next-agents";

export function agentsAcceptanceEnv() {
  return {
    ...acceptanceEnv(),
    NEXT_PUBLIC_AGENTS_ENABLED: "true",
    QUEUEORA_ACCEPTANCE_WEB_DIST: AGENTS_ACCEPTANCE_DIST,
  };
}

export function assertAgentsAcceptanceEnv(env) {
  if (env.NEXT_PUBLIC_AGENTS_ENABLED !== "true") {
    throw new Error("Live Agent browser acceptance requires NEXT_PUBLIC_AGENTS_ENABLED=true.");
  }
  if (env.QUEUEORA_ACCEPTANCE_WEB_DIST !== AGENTS_ACCEPTANCE_DIST) {
    throw new Error("Live Agent browser acceptance requires the acceptance web dist selector.");
  }
  const { NEXT_PUBLIC_AGENTS_ENABLED: _flag, QUEUEORA_ACCEPTANCE_WEB_DIST: _dist, ...ordinary } = env;
  assertAcceptanceEnv(ordinary);
}

export function acceptanceEnv() {
  return {
    QUEUEORA_CS01: "1",
    QUEUEORA_ACCEPTANCE_LABEL: ACCEPTANCE_LABEL,
    DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5436/queueora_cs01",
    REDIS_URL: "redis://127.0.0.1:6381/0",
    MEDIA_STORAGE_PATH: mediaRoot,
    OPENAI_API_KEY: SYNTHETIC_OPENAI_KEY,
    BETTER_AUTH_SECRET: "cs01-local-test-secret-not-a-credential",
    BETTER_AUTH_URL: `http://127.0.0.1:${APP_PORT}`,
    NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${APP_PORT}`,
    NEXT_PUBLIC_AGENTS_ENABLED: "",
    QUEUEORA_ACCEPTANCE_WEB_DIST: "",
    ...processKeys(["PATH", "PATHEXT", "SystemRoot", "windir", "ComSpec", "TEMP", "TMP", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "PROGRAMDATA", "SystemDrive"]),
  };
}

function processKeys(names) {
  const picked = {};
  for (const name of names) {
    if (process.env[name]) picked[name] = process.env[name];
  }
  return picked;
}

export function assertDatabaseUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("Database protocol is not permitted.");
  }
  if (url.hostname !== "127.0.0.1") {
    throw new Error("Database host must be loopback 127.0.0.1.");
  }
  if (url.port !== "5436") {
    throw new Error("Database port must be 5436.");
  }
  if (url.pathname !== "/queueora_cs01") {
    throw new Error("Database name must be queueora_cs01.");
  }
  if (url.username !== "postgres") {
    throw new Error("Database user must be the disposable postgres user.");
  }
}

export function assertRedisUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "redis:") {
    throw new Error("Queue protocol is not permitted.");
  }
  if (url.hostname !== "127.0.0.1") {
    throw new Error("Queue host must be loopback 127.0.0.1.");
  }
  if (url.port !== "6381") {
    throw new Error("Queue port must be 6381.");
  }
  if (url.pathname !== "/0" && url.pathname !== "") {
    throw new Error("Queue database index must be 0.");
  }
}

export function assertMediaPath(raw) {
  const resolved = path.resolve(raw);
  const expected = mediaRoot;
  if (resolved !== expected) {
    throw new Error("Media path is not the acceptance directory.");
  }
  try {
    const real = realpathSync(resolved);
    if (path.resolve(real) !== expected) {
      throw new Error("Media path resolves outside the acceptance directory.");
    }
  } catch (error) {
    if (error && error.code !== "ENOENT") throw error;
  }
}

export function assertAcceptanceEnv(env) {
  if (env.QUEUEORA_CS01 !== "1") {
    throw new Error("QUEUEORA_CS01=1 is required.");
  }
  if (env.QUEUEORA_ACCEPTANCE_LABEL !== ACCEPTANCE_LABEL) {
    throw new Error("Acceptance label does not match this package.");
  }
  assertDatabaseUrl(env.DATABASE_URL ?? "");
  assertRedisUrl(env.REDIS_URL ?? "");
  assertMediaPath(env.MEDIA_STORAGE_PATH ?? "");
  if (env.OPENAI_API_KEY !== SYNTHETIC_OPENAI_KEY) {
    throw new Error("OPENAI_API_KEY must be the synthetic acceptance value.");
  }
  if (env.NEXT_PUBLIC_AGENTS_ENABLED === "true") {
    throw new Error("Ordinary acceptance must not enable Live Agents.");
  }
  if (env.QUEUEORA_ACCEPTANCE_WEB_DIST === AGENTS_ACCEPTANCE_DIST) {
    throw new Error("Ordinary acceptance must not select the agents web dist.");
  }
  const leaked = ["RESEND_API_KEY", "META_APP_SECRET", "LINKEDIN_CLIENT_SECRET", "CS01_SENTINEL_SHOULD_NOT_LEAK"];
  for (const key of leaked) {
    if (env[key]) {
      throw new Error(`Acceptance env must not carry ${key}.`);
    }
  }
}

export function parseConnectArgs(args) {
  if (Array.isArray(args[0])) return parseConnectArgs(args[0]);
  const [options, second] = args;
  if (typeof options === "string") {
    return;
  }
  if (typeof options === "number") {
    if (typeof second !== "string" || second.length === 0) {
      throw new Error("CS-01 blocked ambiguous TCP destination.");
    }
    assertTcpAllowed(second, options);
    return;
  }
  if (!options || typeof options !== "object") {
    throw new Error("CS-01 blocked unsupported connection arguments.");
  }
  if (typeof options.path === "string" && options.path.length > 0 && options.port === undefined) {
    return;
  }
  const host = options.host ?? options.hostname;
  const hasHost = typeof host === "string" && host.length > 0;
  const hasPort = options.port !== undefined && options.port !== null && options.port !== "";
  if (!hasHost || !hasPort) {
    throw new Error("CS-01 blocked ambiguous TCP destination.");
  }
  assertTcpAllowed(host, options.port);
}

export function assertTcpAllowed(host, port) {
  const normalized = host === "localhost" ? "127.0.0.1" : host;
  const allowed = new Set(["5436", "6381", String(APP_PORT)]);
  if (normalized !== "127.0.0.1" || !allowed.has(String(port))) {
    throw new Error(`CS-01 blocked TCP ${host}:${port}`);
  }
}

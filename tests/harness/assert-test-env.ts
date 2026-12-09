const REQUIRED_PORT = "5436";
const REQUIRED_DB = "queueora_cs01";
const REQUIRED_VALKEY_PORT = "6381";
const REQUIRED_MEDIA_SEGMENT = "queueora-cs01-media";

export function assertCs01TestEnvironment(env: NodeJS.ProcessEnv = process.env) {
  if (env.QUEUEORA_CS01 !== "1") {
    throw new Error("QUEUEORA_CS01=1 is required. Refusing to run against an unmarked environment.");
  }

  const databaseUrl = env.DATABASE_URL ?? "";
  if (!databaseUrl.includes(`:${REQUIRED_PORT}/`) || !databaseUrl.endsWith(`/${REQUIRED_DB}`)) {
    throw new Error(
      "DATABASE_URL must target 127.0.0.1 port 5436 and database queueora_cs01.",
    );
  }
  if (databaseUrl.includes(":5434/") || databaseUrl.includes(":5432/") || databaseUrl.includes("/socialbd")) {
    throw new Error("DATABASE_URL points at a development or default database. Refusing.");
  }

  const redisUrl = env.REDIS_URL ?? "";
  if (!redisUrl.includes(`:${REQUIRED_VALKEY_PORT}`)) {
    throw new Error("REDIS_URL must target port 6381.");
  }
  if (redisUrl.includes(":6379")) {
    throw new Error("REDIS_URL points at the Compose Valkey port. Refusing.");
  }

  const media = env.MEDIA_STORAGE_PATH ?? "";
  if (!media.includes(REQUIRED_MEDIA_SEGMENT)) {
    throw new Error("MEDIA_STORAGE_PATH must be the CS-01 disposable directory.");
  }

  const openai = env.OPENAI_API_KEY?.trim() ?? "";
  if (openai.length > 0) {
    throw new Error("OPENAI_API_KEY must be empty during CS-01 tests.");
  }
}

const BLOCKED_HOSTS = ["api.openai.com", "graph.facebook.com", "api.linkedin.com", "api.resend.com"];

export function assertOutboundAllowed(url: string) {
  const host = new URL(url).hostname;
  if (BLOCKED_HOSTS.includes(host)) {
    throw new Error(`Outbound request to ${host} is rejected in CS-01.`);
  }
}

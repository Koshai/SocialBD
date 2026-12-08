import { execFileSync } from "node:child_process";
import path from "node:path";

export default function globalSetup() {
  execFileSync(process.execPath, ["tests/harness/seed-cs01.mjs"], {
    cwd: path.resolve("."),
    stdio: "inherit",
    env: {
      ...process.env,
      QUEUEORA_CS01: "1",
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5436/queueora_cs01",
      REDIS_URL: "redis://127.0.0.1:6381",
      MEDIA_STORAGE_PATH: path.resolve("storage/queueora-cs01-media"),
      OPENAI_API_KEY: "",
      RESEND_API_KEY: "",
    },
  });
}

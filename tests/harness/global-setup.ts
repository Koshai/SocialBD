import { execFileSync } from "node:child_process";

import { acceptanceEnv } from "./acceptance-env.mjs";

export default function globalSetup() {
  execFileSync(process.execPath, ["tests/harness/lifecycle.mjs", "reset"], {
    stdio: "inherit",
    env: acceptanceEnv(),
  });
}

import { execFileSync } from "node:child_process";

execFileSync(process.execPath, ["tests/harness/lifecycle.mjs", "teardown"], { stdio: "inherit" });

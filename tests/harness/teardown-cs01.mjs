import { execFileSync } from "node:child_process";

for (const name of ["queueora-cs01-pg", "queueora-cs01-valkey"]) {
  execFileSync("docker", ["rm", "-f", name], { stdio: "inherit" });
}

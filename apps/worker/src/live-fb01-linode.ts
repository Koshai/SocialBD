import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { launcherStatus } from "./live-fb01-launcher";

const QUESTIONS = [
  "What services do you offer?",
  "আপনারা কী কী সার্ভিস দেন?",
  "How much is a custom website?",
  "What training courses do you offer?",
  "What is your address and phone number?",
  "What is your latest Facebook post?",
  "What is the offer in your latest promotional image?",
  "What are your business hours?",
  "Do you offer AutoCAD training?",
];

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const mode = args.find((arg) => arg === "--retrieve" || arg === "--diagnose" || arg === "--generate");
if (!mode) fail("Pass exactly one of --retrieve, --diagnose, or --generate.");
const only: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--only") {
    const value = args[index + 1]?.trim();
    if (!value || !QUESTIONS.includes(value)) fail("--only must be one of the nine questions.");
    only.push(value);
  }
}
const expected = only.length > 0 ? only : QUESTIONS;
if (!process.env.LIVE_FB01_PAGE_ID || !process.env.LIVE_FB01_PAGE_TOKEN || !process.env.LIVE_FB01_PROMPT_FILE) {
  fail("Set LIVE_FB01_PAGE_ID, LIVE_FB01_PAGE_TOKEN, and LIVE_FB01_PROMPT_FILE in this private shell.");
}

const directory = mkdtempSync(path.join(tmpdir(), "live-fb01-"));
const tempPrompt = path.join(directory, "prompt.txt");
copyFileSync(process.env.LIVE_FB01_PROMPT_FILE, tempPrompt);
const env = { ...process.env, LIVE_FB01_PROMPT_FILE: tempPrompt };
const childArgs = ["live-fb01:preview", "--", mode, ...only.flatMap((question) => ["--only", question])];
const child = spawn("pnpm", childArgs, {
  cwd: process.cwd(),
  env,
  shell: process.platform === "win32",
  stdio: ["ignore", "pipe", "pipe"],
});
let stdout = "";
child.stdout.setEncoding("utf8");
child.stderr.setEncoding("utf8");
child.stdout.on("data", (chunk: string) => {
  stdout += chunk;
  process.stdout.write(chunk);
});
child.stderr.on("data", (chunk: string) => {
  process.stderr.write(chunk);
});
child.on("close", (code) => {
  rmSync(directory, { recursive: true, force: true });
  if (mode !== "--generate") process.exit(code ?? 1);
  process.exit(launcherStatus(stdout, expected, code ?? 1));
});

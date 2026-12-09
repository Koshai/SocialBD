import fs from "node:fs";
import path from "node:path";
import net from "node:net";

import { parseConnectArgs, SYNTHETIC_OPENAI_KEY } from "./acceptance-env.mjs";

globalThis.__CS01_ISOLATION = "preload";

function isDotEnv(target) {
  const base = path.basename(String(target));
  return base === ".env" || base.startsWith(".env.");
}

const readFileSync = fs.readFileSync;
fs.readFileSync = function (target, options) {
  if (isDotEnv(target)) return options ? "" : Buffer.alloc(0);
  return readFileSync.call(this, target, options);
};

const readFile = fs.readFile;
fs.readFile = function (target, options, callback) {
  if (typeof options === "function") {
    callback = options;
    options = undefined;
  }
  if (isDotEnv(target)) {
    const value = options && options.encoding ? "" : Buffer.alloc(0);
    process.nextTick(() => callback(null, value));
    return;
  }
  return readFile.call(this, target, options, callback);
};

const promisesReadFile = fs.promises.readFile;
fs.promises.readFile = async function (target, options) {
  if (isDotEnv(target)) return options ? "" : Buffer.alloc(0);
  return promisesReadFile.call(this, target, options);
};

if (process.env.CS01_PRELOAD_DOTENV_ONLY === "1") {
  // The production build's worker uses an ephemeral loopback port. Skip the TCP hook there.
} else {
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (options, ...rest) {
  parseConnectArgs([options, ...rest]);
  return connect.call(this, options, ...rest);
};

function fixtureContent(mode) {
  if (mode === "valid") return JSON.stringify({ title: "CS01 generated title", body: "CS01 generated body", tags: ["eid"] });
  if (mode === "expand") return JSON.stringify({ title: "CS01 expanded title", body: "CS01 expanded body", tags: ["sale"] });
  if (mode === "brainstorm") {
    return JSON.stringify({
      ideas: [
        { title: "CS01 brainstorm one", body: "First synthetic draft", tags: ["one"] },
        { title: "CS01 brainstorm two", body: "Second synthetic draft", tags: ["two"] },
      ],
    });
  }
  if (mode === "malformed") return "this is not json";
  if (mode === "empty") return "";
  if (mode === "caption") return "CS01 caption fixture";
  return null;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = async function (input, init) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (typeof url === "string" && url.startsWith("https://api.openai.com/")) {
    const header = init?.headers?.Authorization ?? init?.headers?.authorization ?? "";
    if (header !== `Bearer ${SYNTHETIC_OPENAI_KEY}`) {
      throw new Error("CS-01 blocked an OpenAI call without the synthetic key.");
    }
    const raw = typeof init?.body === "string" ? init.body : "";
    const mode = raw.match(/CS01-MODE:([a-z]+)/)?.[1] ?? "";
    if (mode === "error") {
      return new Response(JSON.stringify({ error: { message: "synthetic provider error" } }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    }
    if (mode === "broken") {
      return new Response("not-json", { status: 200, headers: { "content-type": "text/plain" } });
    }
    const content = fixtureContent(mode);
    if (content === null) {
      throw new Error("CS-01 blocked an unrecognized OpenAI fixture.");
    }
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  return originalFetch.apply(this, [input, init]);
};
}

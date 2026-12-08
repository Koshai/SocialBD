import fs from "node:fs";
import path from "node:path";
import net from "node:net";

import { assertTcpAllowed } from "./acceptance-env.mjs";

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

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (options, ...rest) {
  let host = "127.0.0.1";
  let port;
  if (typeof options === "object" && options) {
    host = options.host ?? options.hostname ?? host;
    port = options.port;
  } else if (typeof options === "number") {
    port = options;
    if (typeof rest[0] === "string") host = rest[0];
  }
  if (port !== undefined) assertTcpAllowed(host, port);
  return connect.call(this, options, ...rest);
};

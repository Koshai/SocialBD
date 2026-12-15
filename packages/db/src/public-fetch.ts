import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

export function isBlockedHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }
  if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const octets = ipv4.slice(1).map(Number);
  if (octets.some((n) => n > 255)) return true;
  const a = octets[0] ?? 0;
  const b = octets[1] ?? 0;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export type LookupAddress = { address: string; family: number };

type LookupFn = (hostname: string, options: { all: true; verbatim: true }) => Promise<LookupAddress[]>;

function expandIpv6(address: string): number[] | null {
  const lower = address.toLowerCase().split("%")[0] ?? "";
  const dotted = lower.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  const normalized = dotted
    ? `${dotted[1]}${(() => {
        const octets = dotted[2]?.split(".").map(Number) ?? [];
        const hi = ((octets[0] ?? 0) << 8) | (octets[1] ?? 0);
        const lo = ((octets[2] ?? 0) << 8) | (octets[3] ?? 0);
        return `${hi.toString(16)}:${lo.toString(16)}`;
      })()}`
    : lower;
  const halves = normalized.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = halves.length === 2 ? 8 - left.length - right.length : 0;
  if (missing < 0) return null;
  const fields = halves.length === 2 ? [...left, ...Array(missing).fill("0"), ...right] : left;
  if (fields.length !== 8) return null;
  const parts = fields.map((field) => Number.parseInt(field || "0", 16));
  if (parts.some((part) => Number.isNaN(part) || part > 0xffff)) return null;
  return parts;
}

function isPrivateIpv4(address: string) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part > 255)) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  // 192.0.0.0/16 covers 192.0.0.0/24 and documentation range 192.0.2.0/24.
  if (a === 192 && b === 0) return true;
  if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  if (a === 198 && b === 18) return true;
  if (a === 198 && b === 19) return true;
  if (a === 198 && b === 51) return true;
  if (a === 203 && b === 0) return true;
  if (a !== undefined && a >= 224) return true;
  return false;
}

export function isPrivateIp(address: string) {
  const raw = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (raw.includes(":")) {
    const parts = expandIpv6(raw);
    if (!parts) return true;
    if (parts.every((part) => part === 0) || (parts.slice(0, 7).every((part) => part === 0) && parts[7] === 1)) return true;
    const first = parts[0] ?? 0;
    if (first >= 0xfe80 && first <= 0xfebf) return true;
    if ((first & 0xfe00) === 0xfc00) return true;
    if (first >= 0xff00) return true;
    if (first === 0x2001 && parts[1] === 0x0db8) return true;
    if (parts.slice(0, 5).every((part) => part === 0) && parts[5] === 0xffff) {
      const hi = parts[6] ?? 0;
      const lo = parts[7] ?? 0;
      return isPrivateIpv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return false;
  }
  return isPrivateIpv4(raw);
}

export async function resolvePublicAddress(hostname: string, lookupImpl?: LookupFn) {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || isBlockedHost(host)) throw new Error("Blocked host.");
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Private network address.");
    return { address: host, family: host.includes(":") ? 6 : 4 };
  }
  const lookup = lookupImpl ?? ((name, options) => dns.lookup(name, options));
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length) throw new Error("DNS lookup failed.");
  for (const record of records) {
    if (isPrivateIp(record.address)) throw new Error("Private network address.");
  }
  const chosen = records.find((record) => record.family === 4) ?? records[0];
  if (!chosen) throw new Error("DNS lookup failed.");
  return chosen;
}

function assertHttps(url: URL) {
  if (url.protocol !== "https:") throw new Error("HTTPS is required.");
  if (url.port && url.port !== "443") throw new Error("HTTPS port 443 is required.");
  if (url.username || url.password) throw new Error("Credential URLs are not fetched.");
}

export async function readResponseBytes(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  if (!reader) {
    const buffered = Buffer.from(await response.arrayBuffer());
    if (buffered.byteLength > maxBytes) throw new Error("Response exceeded byte limit.");
    return buffered;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Response exceeded byte limit.");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

type PinnedRequest = {
  statusCode?: number;
  headers: http.IncomingHttpHeaders;
  stream: AsyncIterable<Buffer>;
};

export async function fetchPinned(
  start: URL,
  input: {
    maxBytes: number;
    deadline: number;
    headers?: Record<string, string>;
    lookupImpl?: LookupFn;
    requestImpl?: (options: https.RequestOptions) => PinnedRequest;
    stayOnHost?: string;
  },
) {
  let current = new URL(start);
  assertHttps(current);
  for (let hop = 0; hop < 3; hop += 1) {
    if (Date.now() > input.deadline) throw new Error("Retrieval timed out.");
    assertHttps(current);
    const target = await resolvePublicAddress(current.hostname, input.lookupImpl);
    const options: https.RequestOptions = {
      protocol: current.protocol,
      host: target.address,
      servername: current.hostname,
      family: target.family,
      method: "GET",
      path: `${current.pathname}${current.search}`,
      headers: { ...input.headers, host: current.host },
      timeout: Math.max(1, input.deadline - Date.now()),
    };
    const response = input.requestImpl
      ? input.requestImpl(options)
      : await nodeRequest(options);
    const status = response.statusCode ?? 0;
    if (status >= 300 && status < 400) {
      destroyStream(response.stream);
      const location = response.headers.location;
      const redirect = Array.isArray(location) ? location[0] : location;
      if (!redirect) throw new Error("Redirect was not usable.");
      const next = new URL(redirect, current);
      if (next.protocol !== "https:") throw new Error("HTTPS downgrade is rejected.");
      assertHttps(next);
      const sameHost = next.hostname.toLowerCase() === current.hostname.toLowerCase();
      if (!sameHost) {
        next.search = "";
        if (input.headers) input.headers = withoutCredentialHeaders(input.headers);
      }
      if (input.stayOnHost && next.hostname.toLowerCase() !== input.stayOnHost.toLowerCase()) {
        throw new Error("Redirect left the trusted origin.");
      }
      current = next;
      continue;
    }
    if (status < 200 || status >= 300) throw new Error(`Fetch failed (${status}).`);
    const body = await readIterable(response.stream, input.maxBytes);
    return { url: current, status, headers: response.headers, body };
  }
  throw new Error("Redirect was not usable.");
}

function nodeRequest(options: https.RequestOptions) {
  const lib = options.protocol === "http:" ? http : https;
  return new Promise<PinnedRequest>((resolve, reject) => {
    const req = lib.request(options, (response) => {
      resolve({ statusCode: response.statusCode, headers: response.headers, stream: response });
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error("Retrieval timed out."));
    });
    req.end();
  });
}

function withoutCredentialHeaders(headers: Record<string, string>) {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (/^(authorization|cookie|proxy-authorization)$/i.test(key)) continue;
    next[key] = value;
  }
  return next;
}

function destroyStream(stream: AsyncIterable<Buffer>) {
  const maybe = stream as AsyncIterable<Buffer> & { destroy?: () => void };
  maybe.destroy?.();
}

async function readIterable(stream: AsyncIterable<Buffer>, maxBytes: number) {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += bytes.byteLength;
    if (total > maxBytes) throw new Error("Response exceeded byte limit.");
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}

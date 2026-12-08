const allowedHosts = new Set(["127.0.0.1", "localhost"]);

function hostOf(input) {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  return new URL(raw).hostname;
}

export function assertTestFetchAllowed(input) {
  const host = hostOf(input);
  if (!allowedHosts.has(host)) {
    throw new Error(`CS-01 blocked outbound request to ${host}`);
  }
}

const original = globalThis.fetch?.bind(globalThis);
if (original) {
  globalThis.fetch = async (input, init) => {
    assertTestFetchAllowed(input);
    return original(input, init);
  };
}

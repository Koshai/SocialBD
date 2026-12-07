const GRAPH_VERSION = "v21.0";
const MAX_URLS = 3;
const MAX_HTML_BYTES = 200_000;
const MAX_CONTEXT_CHARS = 6_000;
const FETCH_TIMEOUT_MS = 8_000;

type PageProfile = {
  about?: string;
  description?: string;
  biography?: string;
  website?: string;
};

export type AllowedPageWebsite = {
  url: string;
  host: string;
};

function isBlockedHost(hostname: string) {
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

function normalizeHttpUrl(raw: string): AllowedPageWebsite | null {
  const trimmed = raw.trim().replace(/[),.;]+$/, "");
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (isBlockedHost(parsed.hostname)) return null;
  parsed.hash = "";
  return { url: parsed.toString(), host: parsed.hostname.toLowerCase() };
}

/** URLs written in the page bio/description, plus the page's own website field. */
export function extractAllowedPageWebsites(profile: PageProfile): AllowedPageWebsite[] {
  const blobs = [profile.about, profile.description, profile.biography, profile.website]
    .filter((value): value is string => Boolean(value?.trim()));
  const found: AllowedPageWebsite[] = [];
  const seen = new Set<string>();

  for (const blob of blobs) {
    const explicit = blob.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
    const bare = blob.match(/\b(?:www\.)[^\s<>"']+/gi) ?? [];
    const candidates = [...explicit, ...bare];
    if (blob === profile.website && candidates.length === 0) {
      candidates.push(blob);
    }
    for (const candidate of candidates) {
      const normalized = normalizeHttpUrl(candidate);
      if (!normalized || seen.has(normalized.host)) continue;
      seen.add(normalized.host);
      found.push(normalized);
      if (found.length >= MAX_URLS) return found;
    }
  }

  return found;
}

async function graphGetProfile(
  pageId: string,
  accessToken: string,
  platform: string,
): Promise<PageProfile> {
  const fields =
    platform === "instagram" ? "biography,website" : "about,description,website";
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}`);
  url.searchParams.set("fields", fields);
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url);
  const json = (await response.json()) as PageProfile & { error?: { message?: string } };
  if (!response.ok || json.error) {
    throw new Error(json.error?.message ?? `Meta profile read failed (${response.status}).`);
  }
  return json;
}

function htmlToText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function readAllowedPage(start: AllowedPageWebsite) {
  let current = new URL(start.url);
  for (let hop = 0; hop < 3; hop += 1) {
    if (current.hostname.toLowerCase() !== start.host) {
      throw new Error("Redirect left the page website.");
    }
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: "text/html,text/plain" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) break;
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) {
      throw new Error(`Website fetch failed (${response.status}).`);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|text\/plain/i.test(contentType)) {
      throw new Error("Website did not return text.");
    }
    const html = (await response.text()).slice(0, MAX_HTML_BYTES);
    return htmlToText(html).slice(0, MAX_CONTEXT_CHARS);
  }
  throw new Error("Website redirect was not usable.");
}

/**
 * Text from websites named in the connected Page or Instagram bio, description, or website field.
 * Customer messages and other hosts are not fetched.
 */
export async function loadPromotedWebsiteContext(input: {
  providerAccountId: string;
  accessToken: string;
  platform: string;
}) {
  const profile = await graphGetProfile(
    input.providerAccountId,
    input.accessToken,
    input.platform,
  );
  const allowed = extractAllowedPageWebsites(profile);
  if (allowed.length === 0) return "";

  const sections: string[] = [];
  for (const site of allowed) {
    try {
      const text = await readAllowedPage(site);
      if (text) {
        sections.push(`Source: ${site.url}\n${text}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Website fetch failed.";
      console.warn(`[agent] Skipped ${site.host}: ${message}`);
    }
  }
  return sections.join("\n\n").slice(0, MAX_CONTEXT_CHARS);
}

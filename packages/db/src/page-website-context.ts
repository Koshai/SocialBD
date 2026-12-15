import { fetchPinned, isBlockedHost, readResponseBytes } from "./public-fetch";
import { replyIntent } from "./reply-intent";
import { extractTrainingFromHtml, trainingStructureBlock } from "./training-structure";

const GRAPH_VERSION = "v21.0";
const MAX_URLS = 3;
const MAX_HTML_BYTES = 200_000;
const MAX_INTERNAL_PAGES = 4;
const PER_PAGE_CHARS = 8_000;
const MAX_CONTEXT_CHARS = 16_000;
const FETCH_TIMEOUT_MS = 8_000;
const OVERALL_TIMEOUT_MS = 20_000;
const PATH_HINTS = ["service", "training", "course", "about", "contact", "faq", "academy"];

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
  fetchImpl: typeof fetch | undefined,
): Promise<PageProfile> {
  const fields =
    platform === "instagram" ? "biography,website" : "about,description,website";
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}`);
  url.searchParams.set("fields", fields);
  url.searchParams.set("access_token", accessToken);
  const payload = fetchImpl
    ? JSON.parse((await readResponseBytes(await fetchImpl(url), 200_000)).toString("utf8"))
    : JSON.parse((await fetchPinned(url, {
      maxBytes: 200_000,
      deadline: Date.now() + FETCH_TIMEOUT_MS,
      stayOnHost: "graph.facebook.com",
    })).body.toString("utf8"));
  const json = payload as PageProfile & { error?: { message?: string } };
  if (json.error) throw new Error(json.error.message ?? "Meta profile read failed.");
  return json;
}

export function htmlToReadable(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<h[1-3][^>]*>/gi, "\nHeading: ")
    .replace(/<\/(p|div|li|h[1-3]|tr|section)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

const STOP_WORDS = new Set([
  "what", "your", "the", "and", "how", "much", "are", "you", "offer", "latest",
  "facebook", "post", "where", "when", "this", "that", "with", "from", "for", "can", "does",
]);

function questionTokens(question: string) {
  return question
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function isAssetLink(url: URL) {
  const path = url.pathname.toLowerCase();
  return /\.(png|jpe?g|gif|webp|svg|css|js|pdf|zip|mp4|ico|woff2?)$/.test(path)
    || /\/(images|img|assets|static|wp-content|uploads)(\/|$)/.test(path);
}

function isContactLine(line: string) {
  return /phone|tel|mobile|address|email|contact|ফোন|ঠিকানা|ইমেইল|\+\d[\d\s()-]{6,}/i.test(line);
}

/** Keep headings, contact lines, and lines that match the question, including text at the end of a long page. */
export function selectPageText(text: string, question: string) {
  const lines = text.split("\n").map((line) => (line.length > 400 ? `${line.slice(0, 400)}…` : line));
  const unique = lines.filter((line, index) => line && lines.indexOf(line) === index);
  if (unique.join("\n").length <= PER_PAGE_CHARS) return unique.join("\n");
  const intent = replyIntent(question);
  const tokens = questionTokens(question);
  const chosen: string[] = [];
  const seen = new Set<string>();
  const push = (line: string) => {
    if (!line || seen.has(line)) return;
    seen.add(line);
    chosen.push(line);
  };
  let keepAfterCourseHeading = 0;
  for (const line of unique) {
    if (line.startsWith("Heading:")) {
      push(line);
      keepAfterCourseHeading = intent.courses && /course|training|class|workshop|academy|service|কোর্স|ট্রেনিং|সার্ভিস/i.test(line) ? 8 : 0;
      continue;
    }
    if (keepAfterCourseHeading > 0) {
      keepAfterCourseHeading -= 1;
      if (line.length <= 80) push(line);
      continue;
    }
    if (isContactLine(line)) push(line);
    else if (intent.services && /develop|design|market|solution|service|সার্ভিস|অ্যাপ/i.test(line)) push(line);
    else if (intent.courses && /course|training|class|workshop|academy|কোর্স|ট্রেনিং/i.test(line)) push(line);
    else if (intent.pricing && /price|pricing|cost|quote|fee|charge|bdt|taka|৳|\$/i.test(line)) push(line);
    else if (tokens.some((token) => line.toLowerCase().includes(token))) push(line);
  }
  if (!intent.services && !intent.pricing && !intent.courses && !intent.contact) {
    for (const line of unique.slice(0, 12)) push(line);
    for (const line of unique.slice(-12)) push(line);
  }
  return chosen.join("\n").slice(0, PER_PAGE_CHARS);
}

export function removedByFiltering(text: string, question: string) {
  const kept = new Set(selectPageText(text, question).split("\n"));
  return text
    .split("\n")
    .map((line) => (line.length > 400 ? `${line.slice(0, 400)}…` : line.trim()))
    .filter((line) => line && !kept.has(line))
    .slice(0, 30);
}

export function rankInternalLinks(html: string, base: URL, question: string) {
  const tokens = questionTokens(question);
  const intent = replyIntent(question);
  const scored: Array<{ url: string; score: number }> = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
    let parsed: URL;
    try {
      parsed = new URL(match[1] ?? "", base);
    } catch {
      continue;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
    if (parsed.hostname.toLowerCase() !== base.hostname.toLowerCase()) continue;
    if (isBlockedHost(parsed.hostname) || isAssetLink(parsed)) continue;
    parsed.hash = "";
    const key = parsed.toString();
    if (seen.has(key) || key === base.toString()) continue;
    seen.add(key);
    const haystack = `${parsed.pathname} ${match[1]}`.toLowerCase();
    let score = 0;
    for (const hint of PATH_HINTS) {
      if (haystack.includes(hint)) score += 3;
    }
    if (intent.pricing && /price|pricing|quote|cost/.test(haystack)) score += 3;
    if (intent.courses && /course|training|academy/.test(haystack)) score += 3;
    if (intent.contact && /contact|about/.test(haystack)) score += 3;
    if (intent.services && /service/.test(haystack)) score += 3;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 2;
    }
    if (score > 0) scored.push({ url: key, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_INTERNAL_PAGES)
    .map((item) => item.url);
}

type FetchedPage = { url: string; html: string };

async function fetchPublicPage(
  startUrl: string,
  expectedHost: string,
  fetchImpl: typeof fetch | undefined,
  deadline: number,
): Promise<FetchedPage> {
  let current = new URL(startUrl);
  for (let hop = 0; hop < 3; hop += 1) {
    if (Date.now() > deadline) throw new Error("Website retrieval timed out.");
    if (isBlockedHost(current.hostname) || current.hostname.toLowerCase() !== expectedHost) {
      throw new Error("Redirect left the page website.");
    }
    if (!fetchImpl) {
      const pinned = await fetchPinned(current, {
        maxBytes: MAX_HTML_BYTES,
        deadline,
        headers: { accept: "text/html,text/plain" },
        stayOnHost: expectedHost,
      });
      const contentType = String(pinned.headers["content-type"] ?? "");
      if (!/text\/html|text\/plain/i.test(contentType)) throw new Error("Website did not return text.");
      if (pinned.url.hostname.toLowerCase() !== expectedHost) throw new Error("Redirect left the page website.");
      return { url: pinned.url.toString(), html: pinned.body.toString("utf8") };
    }
    const response = await fetchImpl(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(Math.min(FETCH_TIMEOUT_MS, Math.max(1, deadline - Date.now()))),
      headers: { Accept: "text/html,text/plain" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) break;
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) throw new Error(`Website fetch failed (${response.status}).`);
    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|text\/plain/i.test(contentType)) throw new Error("Website did not return text.");
    const html = (await readResponseBytes(response, MAX_HTML_BYTES)).toString("utf8");
    return { url: current.toString(), html };
  }
  throw new Error("Website redirect was not usable.");
}

export function assembleWebsiteContext(pages: Array<{ url: string; text: string }>, question: string) {
  const tokens = questionTokens(question);
  const ranked = pages
    .map((page) => {
      const selected = selectPageText(page.text, question);
      const intent = replyIntent(question);
      let score = tokens.reduce(
        (total, token) => total + (selected.toLowerCase().includes(token) ? 1 : 0),
        0,
      );
      if (intent.pricing && /price|pricing|cost|quote|fee|charge|taka|৳|\$/i.test(selected)) score += 1;
      if (intent.services && /develop|design|service|সার্ভিস/i.test(selected)) score += 1;
      if (intent.courses && /course|training|কোর্স|ট্রেনিং/i.test(selected)) score += 1;
      if (intent.contact && isContactLine(selected)) score += 1;
      return { url: page.url, selected, score };
    })
    .sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const parts: string[] = [];
  let used = 0;
  const rankedPages = ranked.filter((page) => page.score > 0);
  const chosenPages = rankedPages.length > 0 ? rankedPages : ranked.slice(0, 1);
  for (const page of chosenPages) {
    if (!page.selected || used >= MAX_CONTEXT_CHARS) continue;
    const lines = page.selected.split("\n").filter((line) => {
      if (seen.has(line)) return false;
      seen.add(line);
      return true;
    });
    if (lines.length === 0) continue;
    const block = `Source: ${page.url}\n${lines.join("\n")}`;
    parts.push(block.slice(0, MAX_CONTEXT_CHARS - used));
    used += block.length;
  }
  return parts.join("\n\n").slice(0, MAX_CONTEXT_CHARS);
}

/**
 * Text from the Page's own website field and a bounded set of same-site pages.
 * Customer messages and other hosts are not fetched.
 */
export async function loadPromotedWebsiteContext(input: {
  providerAccountId: string;
  accessToken: string;
  platform: string;
  question?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  onPage?: (page: { url: string; text: string }) => void;
}) {
  const fetchImpl = input.fetchImpl;
  const question = input.question ?? "";
  const profile = await graphGetProfile(
    input.providerAccountId,
    input.accessToken,
    input.platform,
    fetchImpl,
  );
  const allowed = extractAllowedPageWebsites(profile);
  if (allowed.length === 0) return "";
  const deadline = Date.now() + (input.timeoutMs ?? OVERALL_TIMEOUT_MS);
  const pages: Array<{ url: string; text: string }> = [];
  const htmlPages: Array<{ url: string; html: string }> = [];
  for (const site of allowed) {
    try {
      const home = await fetchPublicPage(site.url, site.host, fetchImpl, deadline);
      const links = rankInternalLinks(home.html, new URL(home.url), question);
      const fetched = [home];
      for (const link of links) {
        if (Date.now() > deadline) break;
        try {
          fetched.push(await fetchPublicPage(link, site.host, fetchImpl, deadline));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Website fetch failed.";
          console.warn(`[agent] Skipped ${link}: ${message}`);
        }
      }
      for (const page of fetched) {
        const text = htmlToReadable(page.html);
        const item = { url: page.url, text };
        pages.push(item);
        htmlPages.push({ url: page.url, html: page.html });
        input.onPage?.(item);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Website fetch failed.";
      console.warn(`[agent] Skipped ${site.host}: ${message}`);
    }
  }
  const text = assembleWebsiteContext(pages, question);
  if (!replyIntent(question).courses) return text;
  const seen = new Set<string>();
  const offerings = htmlPages.flatMap((page) => extractTrainingFromHtml(page.html, page.url)).filter((item) => {
    const key = item.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return `${trainingStructureBlock(offerings)}${text}`;
}

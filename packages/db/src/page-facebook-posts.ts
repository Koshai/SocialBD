import { fetchPinned, isBlockedHost, readResponseBytes } from "./public-fetch";
import { questionNeedsImage, replyIntent } from "./reply-intent";
import sharp from "sharp";

const GRAPH_VERSION = "v21.0";
const POST_LIMIT = 10;
const MAX_SELECTED = 5;
const MAX_IMAGES = 2;
const MAX_IMAGE_BYTES = 4_000_000;
const FETCH_TIMEOUT_MS = 8_000;
const OVERALL_TIMEOUT_MS = 15_000;

type GraphAttachment = {
  media_type?: string;
  type?: string;
  title?: string;
  description?: string;
  url?: string;
  media?: { image?: { src?: string } };
  subattachments?: { data?: GraphAttachment[] };
};

type GraphPost = {
  message?: string;
  created_time?: string;
  permalink_url?: string;
  attachments?: { data?: GraphAttachment[] };
};

export type PagePostImage = {
  mimeType: string;
  base64: string;
  caption: string;
  publishedAt: string;
  label: string;
};

const IMAGE_FIELDS = [
  "message",
  "created_time",
  "permalink_url",
  "attachments{media_type,type,title,description,url,media{image{src}},subattachments}",
].join(",");

function questionTokens(question: string) {
  return question
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 2);
}

function isVideoAttachment(attachment: GraphAttachment) {
  const kind = `${attachment.media_type ?? ""} ${attachment.type ?? ""}`.toLowerCase();
  return kind.includes("video") || kind.includes("reel");
}

/** Photo graphics only. Reel and video thumbnails are not promotional images. */
function imageSources(attachment: GraphAttachment): string[] {
  if (isVideoAttachment(attachment)) return [];
  const sources: string[] = [];
  const src = attachment.media?.image?.src;
  if (src) sources.push(src);
  for (const child of attachment.subattachments?.data ?? []) {
    sources.push(...imageSources(child));
  }
  return sources;
}

function captionStatesOffer(message: string | undefined) {
  return /(?:bdt|taka|৳|\$)\s*\d|\d[\d,]*\s*(?:bdt|taka)/i.test(message ?? "");
}

function isPromotionalCaption(message: string | undefined) {
  return /offer|promo|package|discount|deal|bundle|অফার|প্যাকেজ/i.test(message ?? "");
}

export function selectPagePosts(posts: GraphPost[], question: string) {
  const tokens = questionTokens(question).filter((token) => token.length > 3);
  const intent = replyIntent(question);
  const dated = posts
    .filter((post) => post.message?.trim() || post.attachments?.data?.length)
    .map((post) => ({
      post,
      time: Date.parse(post.created_time ?? "") || 0,
    }))
    .sort((a, b) => b.time - a.time);
  const latest = dated[0];
  if (!latest) return [];
  if (intent.latest && !intent.visual) return [latest.post];
  if (intent.visual) {
    const pricedPromotion = dated.filter((item) => isPromotionalCaption(item.post.message) && captionStatesOffer(item.post.message));
    if (pricedPromotion[0]) return [pricedPromotion[0].post];
    const graphics = dated.filter((item) =>
      (item.post.attachments?.data ?? []).some((attachment) => imageSources(attachment).length > 0),
    );
    const promotionalGraphics = graphics.filter((item) => isPromotionalCaption(item.post.message));
    if (promotionalGraphics[0]) return [promotionalGraphics[0].post];
    const imageOnly = graphics.filter((item) => !captionStatesOffer(item.post.message));
    if (imageOnly[0]) return [imageOnly[0].post];
    if (graphics[0]) return [graphics[0].post];
    const promotion = dated.filter((item) => isPromotionalCaption(item.post.message));
    return promotion[0] ? [promotion[0].post] : [];
  }
  const relevant = dated.filter((item) => {
    const caption = item.post.message?.toLowerCase() ?? "";
    return tokens.some((token) => caption.includes(token));
  });
  return relevant.slice(0, 2).map((item) => item.post);
}

async function prepareImage(bytes: Buffer, mimeType: string) {
  if (bytes.byteLength <= 80_000) return { mimeType, base64: bytes.toString("base64") };
  try {
    const fitted = await sharp(bytes)
      .rotate()
      .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    return { mimeType: "image/jpeg", base64: fitted.toString("base64") };
  } catch {
    return null;
  }
}

function publicImageUrl(raw: string) {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (isBlockedHost(parsed.hostname)) return null;
  return parsed;
}

async function readImage(
  raw: string,
  fetchImpl: typeof fetch | undefined,
  deadline: number,
): Promise<{ mimeType: string; base64: string } | null> {
  let current = publicImageUrl(raw);
  if (!current || Date.now() > deadline) return null;
  if (!fetchImpl) {
    try {
      const pinned = await fetchPinned(current, { maxBytes: MAX_IMAGE_BYTES, deadline });
      const mimeType = String(pinned.headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
      if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) return null;
      if (pinned.body.byteLength === 0) return null;
      return prepareImage(pinned.body, mimeType);
    } catch {
      return null;
    }
  }
  for (let hop = 0; hop < 2; hop += 1) {
    const response = await fetchImpl(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(Math.min(FETCH_TIMEOUT_MS, Math.max(1, deadline - Date.now()))),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return null;
      current = publicImageUrl(new URL(location, current).toString());
      if (!current) return null;
      continue;
    }
    if (!response.ok) return null;
    const mimeType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) return null;
    let bytes: Buffer;
    try {
      bytes = await readResponseBytes(response, MAX_IMAGE_BYTES);
    } catch {
      return null;
    }
    if (bytes.byteLength === 0) return null;
    const prepared = await prepareImage(bytes, mimeType);
    if (!prepared) return null;
    return prepared;
  }
  return null;
}

export async function loadFacebookPagePosts(input: {
  pageId: string;
  accessToken: string;
  platform: string;
  question?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}) {
  if (input.platform !== "facebook" && input.platform !== "facebook_page") {
    return { text: "", images: [] as PagePostImage[] };
  }
  const fetchImpl = input.fetchImpl;
  const deadline = Date.now() + (input.timeoutMs ?? OVERALL_TIMEOUT_MS);
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${input.pageId}/published_posts`);
  url.searchParams.set("fields", IMAGE_FIELDS);
  url.searchParams.set("limit", String(POST_LIMIT));
  url.searchParams.set("access_token", input.accessToken);
  const payload = fetchImpl
    ? JSON.parse((await readResponseBytes(await fetchImpl(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }), 500_000)).toString("utf8"))
    : JSON.parse((await fetchPinned(url, {
      maxBytes: 500_000,
      deadline,
      stayOnHost: "graph.facebook.com",
    })).body.toString("utf8"));
  const json = payload as { data?: GraphPost[]; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message ?? "Meta post read failed.");
  const question = input.question ?? "";
  const selected = selectPagePosts(json.data ?? [], question);
  const includeImages = questionNeedsImage(question)
    && selected.some((post) => !captionStatesOffer(post.message));
  const images: PagePostImage[] = [];
  const lines: string[] = [];
  for (const [index, post] of selected.entries()) {
    const caption = post.message?.trim() || "(no caption)";
    const when = post.created_time ?? "unknown time";
    const sources = (post.attachments?.data ?? []).flatMap(imageSources);
    const labels: string[] = [];
    for (const source of includeImages ? sources : []) {
      if (images.length >= MAX_IMAGES) break;
      const image = await readImage(source, fetchImpl, deadline);
      if (!image) continue;
      const label = `Image ${images.length + 1}`;
      images.push({ ...image, caption, publishedAt: when, label });
      labels.push(`${label} belongs to this post only (${when}). Caption: ${caption}`);
    }
    const imageNote = labels.length ? labels.join("\n") : "No image attachment was retrieved.";
    lines.push(
      [
        `${index + 1}. Published ${when}`,
        post.permalink_url ? `Permalink: ${post.permalink_url}` : "",
        caption,
        imageNote,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  return {
    text: lines.join("\n\n"),
    images,
  };
}

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { loadFacebookPagePosts, loadPromotedWebsiteContext, removedByFiltering } from "@socialbd/db";

import { buildAgentReplyRequest, previewAgentReply } from "./openai-agent-reply";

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

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (!key || process.env[key] !== undefined) continue;
    let value = match[2] ?? "";
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function redact(value: string) {
  const token = process.env.LIVE_FB01_PAGE_TOKEN ?? "";
  return token ? value.split(token).join("[redacted]") : value;
}

loadEnvFile(path.resolve(process.cwd(), "../../.env"));
loadEnvFile(path.resolve(process.cwd(), ".env"));

async function main() {
  const generate = process.argv.includes("--generate");
  const retrieve = process.argv.includes("--retrieve");
  const diagnose = process.argv.includes("--diagnose");
  const modes = [generate, retrieve, diagnose].filter(Boolean).length;
  if (modes !== 1) fail("Pass exactly one of --retrieve, --diagnose, or --generate.");
  const only: string[] = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] === "--only") {
      const value = process.argv[index + 1]?.trim();
      if (!value) fail("--only needs the exact question text.");
      only.push(value);
    }
  }
  const questions = only.length > 0 ? QUESTIONS.filter((question) => only.includes(question)) : QUESTIONS;
  if (questions.length === 0) fail("--only did not match one of the nine questions.");
  const pageId = process.env.LIVE_FB01_PAGE_ID?.trim();
  const token = process.env.LIVE_FB01_PAGE_TOKEN?.trim();
  const promptFile = process.env.LIVE_FB01_PROMPT_FILE?.trim();
  if (!pageId || !token) {
    fail("Set LIVE_FB01_PAGE_ID and LIVE_FB01_PAGE_TOKEN in this private shell from the existing server configuration. Do not paste them into chat.");
  }
  if (!promptFile) fail("Set LIVE_FB01_PROMPT_FILE to the saved agent instructions file.");
  const systemPrompt = readFileSync(promptFile, "utf8");
  const language = process.env.LIVE_FB01_LANGUAGE?.trim() || "en";
  const tone = process.env.LIVE_FB01_TONE?.trim() || "warm";
  process.env.LIVE_FB01_PAGE_TOKEN = token;

  for (const question of questions) {
    const started = Date.now();
    const rawPages: Array<{ url: string; text: string }> = [];
    const websiteContext = await loadPromotedWebsiteContext({
      providerAccountId: pageId,
      accessToken: token,
      platform: "facebook_page",
      question,
      onPage: diagnose ? (page) => rawPages.push(page) : undefined,
    });
    const posts = await loadFacebookPagePosts({
      pageId,
      accessToken: token,
      platform: "facebook_page",
      question,
    });
    console.log(`\nQuestion: ${question}`);
    console.log(`Retrieval ms: ${Date.now() - started}`);
    console.log(`Image count: ${posts.images.length}`);
    if (!generate) {
      console.log("Website reference:");
      console.log(redact(websiteContext || "(none)"));
      console.log("Posts:");
      console.log(redact(posts.text || "(none)"));
    } else {
      console.log(`Website characters: ${websiteContext.length}`);
      console.log(`Post characters: ${posts.text.length}`);
    }
    if (diagnose) {
      const request = buildAgentReplyRequest({
        systemPrompt,
        language: question.includes("আপনারা") ? "bn" : language,
        tone,
        incomingText: question,
        channelName: "Page",
        eventType: "messenger",
        websiteContext,
        postContext: posts.text,
        postImages: posts.images,
      }, process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini");
      const system = request.messages[0]?.content ?? "";
      const user = request.messages[1]?.content;
      const removed = rawPages.flatMap((page) => removedByFiltering(page.text, question).map((line) => `${page.url}: ${line}`));
      console.log("Website context:");
      console.log(redact(websiteContext || "(none)"));
      console.log("Facebook captions:");
      console.log(redact(posts.text || "(none)"));
      console.log("System instructions:");
      console.log(redact(typeof system === "string" ? system : ""));
      console.log("User message:");
      console.log(question);
      console.log("Removed by filtering:");
      console.log(removed.length ? redact(removed.join("\n")) : "(none)");
      console.log(`Request characters: ${JSON.stringify(request).length}`);
      console.log(`Image associations: ${posts.images.length === 0 ? "(none)" : posts.images.map((image) => `${image.label} ${image.publishedAt} caption-chars=${image.caption.length} bytes=${Buffer.from(image.base64, "base64").byteLength}`).join("; ")}`);
      if (Array.isArray(user)) {
        const imageParts = user.filter((part) => part.type === "image_url").length;
        console.log(`Image parts: ${imageParts}`);
      }
    }
    if (!generate) continue;
    const generationStarted = Date.now();
    const preview = await previewAgentReply({
      systemPrompt,
      language: question.includes("আপনারা") ? "bn" : language,
      tone,
      incomingText: question,
      channelName: "Page",
      eventType: "messenger",
      websiteContext,
      postContext: posts.text,
      postImages: posts.images,
    });
    console.log(`Generation ms: ${Date.now() - generationStarted}`);
    console.log(`Model: ${preview.model}`);
    console.log(`Tokens: ${JSON.stringify(preview.usage)}`);
    console.log("Preview:");
    console.log(preview.text);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Preview failed.";
  console.error(redact(message));
  process.exit(1);
});

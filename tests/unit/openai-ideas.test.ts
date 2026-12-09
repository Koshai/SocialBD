import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { chatCompletion, getOpenAiConfig } from "../../apps/web/src/lib/openai-client";
import { generatePostCaption } from "../../apps/web/src/lib/openai-caption";
import { brainstormContentIdeas, generateContentIdea } from "../../apps/web/src/lib/openai-ideas";

function jsonResponse(content: string, status = 200) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });
}

describe("existing idea provider parsing", () => {
  it("requires a configured key", () => {
    const previous = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    expect(() => getOpenAiConfig()).toThrow(/not configured/);
    process.env.OPENAI_API_KEY = previous;
  });

  it("parses a structured idea and a brainstorm list", async () => {
    process.env.OPENAI_API_KEY = "unit-only-key";
    global.fetch = async () => jsonResponse(JSON.stringify({ title: "T", body: "B", tags: ["eid"] }));
    await expect(generateContentIdea({ brief: "topic", tone: "professional" })).resolves.toMatchObject({
      title: "T",
      body: "B",
      tagNames: ["eid"],
    });
    global.fetch = async () =>
      jsonResponse(JSON.stringify({ ideas: [{ title: "A", body: "one", tags: [] }] }));
    await expect(brainstormContentIdeas({ brief: "theme", tone: "casual", count: 3 })).resolves.toHaveLength(1);
  });

  it("rejects malformed, empty, and provider-error payloads", async () => {
    process.env.OPENAI_API_KEY = "unit-only-key";
    global.fetch = async () => jsonResponse("not-json");
    await expect(generateContentIdea({ brief: "topic", tone: "casual" })).rejects.toThrow(/invalid JSON/);
    global.fetch = async () => jsonResponse("   ");
    await expect(chatCompletion({ messages: [{ role: "user", content: "x" }] })).rejects.toThrow(/empty/);
    global.fetch = async () =>
      new Response(JSON.stringify({ error: { message: "synthetic provider error" } }), { status: 503 });
    await expect(chatCompletion({ messages: [{ role: "user", content: "x" }] })).rejects.toThrow(/synthetic provider error/);
  });

  it("builds a caption request from tone, language, and brief", async () => {
    process.env.OPENAI_API_KEY = "unit-only-key";
    let seen = "";
    global.fetch = async (_url, init) => {
      seen = String(init && "body" in init ? init.body : "");
      return jsonResponse("CS01 caption fixture");
    };
    await expect(
      generatePostCaption({ brief: "CS01-MODE:caption", tone: "promotional", language: "bn" }),
    ).resolves.toBe("CS01 caption fixture");
    expect(seen).toContain("promotional");
    expect(seen).toContain("Language: bn");
    expect(seen).toContain("Brief: CS01-MODE:caption");
    await expect(generatePostCaption({ brief: "  ", tone: "casual", language: "en" })).rejects.toThrow(/first/);
  });

  it("has no request timeout in the current client", () => {
    const source = readFileSync("apps/web/src/lib/openai-client.ts", "utf8");
    expect(source.includes("AbortSignal")).toBe(false);
    expect(source.includes("setTimeout")).toBe(false);
  });
});
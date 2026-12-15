import { replyIntent } from "@socialbd/db";

export type TrainingOffering = { title: string; source: string };

function normalizeTitle(title: string) {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

function titlesFromLine(line: string) {
  const trimmed = line.replace(/^Heading:\s*/i, "").trim();
  if (!trimmed || trimmed.length > 80) return [];
  if (/ignore previous|phone|address|email|http|bdt|taka|৳/i.test(trimmed)) return [];
  const listed = trimmed.match(/^(?:courses?|training|classes?)\s*:\s*(.+)$/i);
  if (listed?.[1]) {
    return listed[1].split(/,| and /i).map((part) => part.trim()).filter((part) => part.length > 2 && part.length <= 80);
  }
  if (/[.!?].*[.!?]/.test(trimmed)) return [];
  return [trimmed];
}

/** Short advertised titles from retrieved website text, with the page they came from. */
export function extractAdvertisedTraining(websiteContext: string): TrainingOffering[] {
  const found: TrainingOffering[] = [];
  const seen = new Set<string>();
  let source = "retrieved website";
  let collect = false;
  let remaining = 0;
  for (const raw of websiteContext.split("\n")) {
    const line = raw.trim();
    const sourceMatch = line.match(/^Source:\s*(\S+)/i);
    if (sourceMatch?.[1]) {
      source = sourceMatch[1];
      collect = /course|training|class|workshop|academy|service/i.test(source);
      remaining = collect ? 8 : 0;
      continue;
    }
    if (/^Heading:/i.test(line) && /course|training|class|workshop|academy|service|কোর্স|ট্রেনিং|সার্ভিস/i.test(line)) {
      collect = true;
      remaining = 8;
      continue;
    }
    if (!collect || remaining <= 0) continue;
    remaining -= 1;
    for (const title of titlesFromLine(line)) {
      const key = normalizeTitle(title);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      found.push({ title, source });
    }
  }
  return found;
}

export function trainingReferenceSection(question: string, websiteContext: string) {
  if (!replyIntent(question).courses) return "";
  const offerings = extractAdvertisedTraining(websiteContext);
  if (offerings.length === 0) return "";
  const lines = offerings.map((offering) => `- ${offering.title} (source: ${offering.source})`).join("\n");
  return `Identified training offerings. Enumerate every item in this list. Completeness takes precedence over a short reply, including any 1–3 sentence preference.
<identified_training>
${lines}
</identified_training>`;
}

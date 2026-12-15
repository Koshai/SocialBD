export type TrainingOffering = { title: string; source: string };

const TRAINING = /\b(trainings?|courses?|classes?|academ(?:y|ies)|কোর্স|ট্রেনিং)\b/i;

function visibleText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function cleaned(html: string) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ");
}

function add(found: TrainingOffering[], seen: Set<string>, title: string, source: string) {
  const key = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!key || seen.has(key)) return;
  seen.add(key);
  found.push({ title, source });
}

/** Course titles from training sections and from lists or headings nested under a training heading. */
export function extractTrainingFromHtml(html: string, source: string): TrainingOffering[] {
  const page = cleaned(html);
  const found: TrainingOffering[] = [];
  const seen = new Set<string>();
  for (const section of page.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)) {
    if (!TRAINING.test(section[1] ?? "")) continue;
    for (const heading of (section[2] ?? "").matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)) {
      const title = visibleText(heading[1] ?? "");
      if (title) add(found, seen, title, source);
    }
  }
  const marks = [...page.matchAll(/<h([23])\b[^>]*>[\s\S]*?<\/h\1>|<div\b[^>]*class="[^"]*\bheading\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi)];
  for (let index = 0; index < marks.length; index += 1) {
    const mark = marks[index];
    if (!mark || !TRAINING.test(visibleText(mark[0]))) continue;
    const start = (mark.index ?? 0) + mark[0].length;
    const level = mark[1];
    let end = page.length;
    for (let next = index + 1; next < marks.length; next += 1) {
      const candidate = marks[next];
      if (!candidate) continue;
      const sameFamily = level ? Boolean(candidate[1] && candidate[1] <= level) : !candidate[1];
      if (sameFamily) {
        end = candidate.index ?? end;
        break;
      }
    }
    const region = page.slice(start, end);
    if (!level) {
      const nested = [...region.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].map((item) => visibleText(item[1] ?? "")).filter(Boolean);
      for (const title of nested) add(found, seen, title, source);
      continue;
    }
    const immediate = region.replace(/^\s+/, "").match(/^<ul\b[^>]*>([\s\S]*?)<\/ul>/i);
    if (!immediate?.[1]) continue;
    for (const item of immediate[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const title = visibleText(item[1] ?? "");
      if (title) add(found, seen, title, source);
    }
  }
  return found;
}

export function trainingStructureBlock(offerings: TrainingOffering[]) {
  if (offerings.length === 0) return "";
  return `<training_structure>\n${offerings.map((item) => `${item.title} | ${item.source}`).join("\n")}\n</training_structure>\n`;
}

export function readTrainingStructure(websiteContext: string) {
  const match = websiteContext.match(/<training_structure>\n([\s\S]*?)<\/training_structure>\n?/);
  const offerings: TrainingOffering[] = [];
  const seen = new Set<string>();
  for (const line of (match?.[1] ?? "").split("\n")) {
    const split = line.indexOf(" | ");
    if (split <= 0) continue;
    add(offerings, seen, line.slice(0, split).trim(), line.slice(split + 3).trim());
  }
  const rest = match ? websiteContext.replace(match[0], "") : websiteContext;
  return { offerings, rest };
}

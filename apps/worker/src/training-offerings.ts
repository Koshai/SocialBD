import { readTrainingStructure, replyIntent, type TrainingOffering } from "@socialbd/db";

export type { TrainingOffering };

export function extractAdvertisedTraining(websiteContext: string): TrainingOffering[] {
  return readTrainingStructure(websiteContext).offerings;
}

export function trainingReferenceSection(question: string, websiteContext: string) {
  if (!replyIntent(question).courses) return { section: "", websiteContext };
  const parsed = readTrainingStructure(websiteContext);
  if (parsed.offerings.length === 0) return { section: "", websiteContext: parsed.rest };
  const lines = parsed.offerings.map((offering) => `- ${offering.title} (source: ${offering.source})`).join("\n");
  return {
    section: `Identified training offerings. Enumerate every item in this list. Completeness takes precedence over a short reply, including any 1–3 sentence preference.
<identified_training>
${lines}
</identified_training>`,
    websiteContext: parsed.rest,
  };
}

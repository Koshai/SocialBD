export type PreviewRecord = { question: string; answer: string };

const META = /^(Retrieval ms|Image count|Website |Post |Generation ms|Model:|Tokens:|Request characters:|Image associations:|Image parts:|System instructions:|User message:|Removed by filtering:|Facebook captions:)/;

export function readPreviewAnswers(stdout: string): PreviewRecord[] {
  const records: PreviewRecord[] = [];
  let current: { question: string; answer: string[] } | null = null;
  let inAnswer = false;
  for (const line of stdout.split(/\r?\n/)) {
    const questionMatch = line.match(/^Question:\s*(.*)$/);
    if (questionMatch) {
      if (current) records.push({ question: current.question, answer: current.answer.join("\n").trim() });
      const question = (questionMatch[1] ?? "").trim();
      current = question ? { question, answer: [] } : null;
      inAnswer = false;
      continue;
    }
    if (!current) continue;
    const answerMatch = line.match(/^(?:Preview|Answer):\s*(.*)$/);
    if (answerMatch) {
      inAnswer = true;
      if (answerMatch[1]) current.answer.push(answerMatch[1]);
      continue;
    }
    if (inAnswer && !META.test(line)) current.answer.push(line);
  }
  if (current) records.push({ question: current.question, answer: current.answer.join("\n").trim() });
  return records;
}

export function launcherStatus(stdout: string, expected: string[], childExit: number) {
  if (childExit !== 0) return childExit;
  const records = readPreviewAnswers(stdout);
  if (records.length !== expected.length) return 1;
  const seen = new Set<string>();
  for (const record of records) {
    if (!record.answer.trim() || seen.has(record.question)) return 1;
    seen.add(record.question);
  }
  for (const question of expected) {
    if (!seen.has(question)) return 1;
  }
  return 0;
}

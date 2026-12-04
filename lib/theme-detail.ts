export type ThemeMessage = {
  id: string;
  number: number;
  quote: string;
  date: string;
  source: string;
  userType: string | null;
  severity: string;
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function issuePath(theme: string) {
  return `/issues/${encodeURIComponent(theme)}`;
}

export function messageNumbers(rows: { id: string; date: string }[]) {
  const ordered = [...rows].sort(
    (left, right) =>
      left.date.localeCompare(right.date) || left.id.localeCompare(right.id),
  );
  return new Map(ordered.map((row, index) => [row.id, index + 1]));
}

export function formatMessageDate(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return iso;
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

const PATTERN_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "app",
  "for",
  "i",
  "in",
  "is",
  "it",
  "my",
  "of",
  "on",
  "the",
  "this",
  "that",
  "to",
]);

export function sharedPattern(quotes: string[]) {
  if (quotes.length < 2) return null;
  const documents = quotes.map((quote) =>
    quote
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
  let best: { phrase: string; count: number } | null = null;

  for (let size = 2; size <= 4; size += 1) {
    const counts = new Map<string, number>();
    for (const words of documents) {
      const seen = new Set<string>();
      for (let index = 0; index + size <= words.length; index += 1) {
        const gram = words.slice(index, index + size);
        if (gram.every((word) => PATTERN_STOP_WORDS.has(word))) continue;
        const phrase = gram.join(" ");
        if (seen.has(phrase)) continue;
        seen.add(phrase);
        counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
      }
    }
    for (const [phrase, count] of counts) {
      if (count < 2) continue;
      if (
        !best ||
        count > best.count ||
        (count === best.count && phrase.length > best.phrase.length)
      ) {
        best = { phrase, count };
      }
    }
  }

  return best ? `Repeated in the quotes: ${best.phrase}.` : null;
}

export function severityLabel(severity: string) {
  const value = severity.trim().toLowerCase();
  if (!value) return "Unknown";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function storySlug(theme: string) {
  const slug = theme
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "issue";
}

export type StoryDraft = {
  title: string;
  finding: string;
  story: string;
  criteria: string[];
};

function citedNumbers(text: string) {
  const numbers: number[] = [];
  for (const group of text.matchAll(/\((\d+(?:\s*,\s*\d+)*)\)/g)) {
    for (const part of group[1].split(",")) numbers.push(Number(part.trim()));
  }
  return numbers;
}

export function parseStoryDraft(
  payload: unknown,
  allowed: number[],
): StoryDraft | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const finding = typeof record.finding === "string" ? record.finding.trim() : "";
  const story = typeof record.story === "string" ? record.story.trim() : "";
  const criteria = Array.isArray(record.criteria)
    ? record.criteria.filter((item): item is string => typeof item === "string")
    : [];
  const cleanCriteria = criteria.map((item) => item.trim()).filter(Boolean);
  const allowedSet = new Set(allowed);
  const cited = [
    ...citedNumbers(finding),
    ...cleanCriteria.flatMap((item) => citedNumbers(item)),
  ];

  if (!title || title.length > 80) return null;
  if (!finding || citedNumbers(finding).length === 0) return null;
  if (!/^as a [\s\S]+ i want [\s\S]+ so that [\s\S]+/i.test(story)) return null;
  if (cleanCriteria.length === 0 || cleanCriteria.length > 5) return null;
  if (cleanCriteria.some((item) => citedNumbers(item).length === 0)) return null;
  if (cited.some((number) => !allowedSet.has(number))) return null;

  return { title, finding, story, criteria: cleanCriteria };
}

export function storyConfidence(messages: { source: string }[]) {
  const sources = [...new Set(messages.map((message) => message.source).filter(Boolean))];
  const level =
    messages.length < 3 ? "Low" : sources.length > 1 ? "High" : "Medium";
  const sourceText =
    sources.length === 0
      ? "no source stored"
      : sources.length === 1
        ? `one source (${sources[0]})`
        : `${sources.length} sources (${sources.join(", ")})`;
  const count = `${messages.length} message${messages.length === 1 ? "" : "s"}`;
  return `${level}: ${count}, ${sourceText}. No device or OS data yet.`;
}

export function storyMarkdown(input: {
  shown: number;
  total: number;
  numbers: number[];
  draft: StoryDraft;
  confidence: string;
}) {
  const criteria = input.draft.criteria.map((item) => `- ${item}`).join("\n");
  return `# ${input.draft.title}
${input.shown} of ${input.total} messages. Sources: ${input.numbers.join(", ")}.

## Finding
${input.draft.finding}

## Story
${input.draft.story}

## Acceptance criteria
${criteria}

## Confidence
${input.confidence}
`;
}

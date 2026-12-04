export const SEVERITIES = ["high", "medium", "low"] as const;
export const SENTIMENTS = ["negative", "neutral", "positive"] as const;

export type Severity = (typeof SEVERITIES)[number];
export type Sentiment = (typeof SENTIMENTS)[number];

export type TagDraft = {
  id: string;
  theme: string;
  severity: Severity;
  sentiment: Sentiment;
  quote: string;
  quoteVerified: boolean;
};

export type TagRejection = {
  id: string;
  reason: string;
};

export type TagRunResult = {
  error: string | null;
  tagged: number;
  verified: number;
  unverified: number;
  rejected: TagRejection[];
  promptTokens: number;
  completionTokens: number;
  estimatedUsd: number;
  remaining: number;
};

const MINI_INPUT_USD_PER_TOKEN = 0.15 / 1_000_000;
const MINI_OUTPUT_USD_PER_TOKEN = 0.6 / 1_000_000;

export function verifyQuote(message: string, quote: string) {
  const snippet = quote.trim().replace(/\s+/g, " ");
  if (!snippet) return false;
  return message.replace(/\s+/g, " ").includes(snippet);
}

export function normalizeTheme(theme: string) {
  return theme.trim().replace(/\s+/g, " ").toLowerCase();
}

export function estimateTagCostUsd(promptTokens: number, completionTokens: number) {
  const usd =
    promptTokens * MINI_INPUT_USD_PER_TOKEN +
    completionTokens * MINI_OUTPUT_USD_PER_TOKEN;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

export function parseTagPayload(
  payload: unknown,
  messages: Map<string, string>,
): { tags: TagDraft[]; rejected: TagRejection[] } {
  const tags: TagDraft[] = [];
  const rejected: TagRejection[] = [];
  const rows =
    payload &&
    typeof payload === "object" &&
    "tags" in payload &&
    Array.isArray((payload as { tags: unknown }).tags)
      ? (payload as { tags: unknown[] }).tags
      : null;

  if (!rows) {
    return { tags, rejected: [{ id: "", reason: "Model returned no tags array." }] };
  }

  const seen = new Set<string>();

  for (const row of rows) {
    if (!row || typeof row !== "object") {
      rejected.push({ id: "", reason: "A tag was not an object." });
      continue;
    }
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";
    const message = messages.get(id);
    if (!id || message === undefined) {
      rejected.push({ id, reason: "Tag id is not one of the reviews sent." });
      continue;
    }
    if (seen.has(id)) {
      rejected.push({ id, reason: "Duplicate tag for this review." });
      continue;
    }
    seen.add(id);

    const theme = typeof record.theme === "string" ? normalizeTheme(record.theme) : "";
    const severity = record.severity;
    const sentiment = record.sentiment;
    const quote = typeof record.quote === "string" ? record.quote.trim() : "";

    if (!theme) {
      rejected.push({ id, reason: "Theme is empty." });
      continue;
    }
    if (!SEVERITIES.includes(severity as Severity)) {
      rejected.push({ id, reason: "Severity must be high, medium, or low." });
      continue;
    }
    if (!SENTIMENTS.includes(sentiment as Sentiment)) {
      rejected.push({ id, reason: "Sentiment must be negative, neutral, or positive." });
      continue;
    }

    tags.push({
      id,
      theme,
      severity: severity as Severity,
      sentiment: sentiment as Sentiment,
      quote,
      quoteVerified: verifyQuote(message, quote),
    });
  }

  for (const id of messages.keys()) {
    if (!seen.has(id)) {
      rejected.push({ id, reason: "Model returned no tag for this review." });
    }
  }

  return { tags, rejected };
}

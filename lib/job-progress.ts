export type JobStatus = "reading" | "tagging" | "checking" | "ranking" | "done" | "error";

export type JobQuote = { quote: string; source: string };

export type JobView = {
  id: string;
  status: JobStatus;
  step: string;
  processed: number;
  total: number;
  tagged: number;
  negative: number;
  neutral: number;
  positive: number;
  theme: string | null;
  themeCount: number;
  quotes: JobQuote[];
  estimateSeconds: number;
  error: string | null;
  percent: number;
};

export function estimateSeconds(messageCount: number, alreadyTagged = 0) {
  const remaining = Math.max(0, messageCount - alreadyTagged);
  if (remaining === 0) return 5;
  return Math.max(8, Math.round((remaining * 40) / 48));
}

export function stepText(status: JobStatus, processed: number, total: number) {
  if (status === "reading") return `Reading file, ${total} of ${total} rows`;
  if (status === "tagging") return `Tagging messages, ${processed} of ${total}`;
  if (status === "checking") return "Checking quotes";
  if (status === "ranking") return "Ranking themes";
  if (status === "error") return "Something stopped the tagging";
  return "Done";
}

export function barPercent(status: JobStatus, processed: number, total: number) {
  const ratio = total > 0 ? Math.min(1, processed / total) : 0;
  if (status === "reading") return Math.max(4, Math.round(ratio * 8));
  if (status === "tagging") return 8 + Math.round(ratio * 72);
  if (status === "checking") return 86;
  if (status === "ranking") return 94;
  if (status === "done") return 100;
  return Math.round(ratio * 72);
}

export function findingLine(tagged: number, negative: number, positive: number) {
  if (tagged === 0) return null;
  const messages = tagged === 1 ? "message" : "messages";
  if (negative > 0) return `${tagged} ${messages} tagged so far, ${negative} negative.`;
  if (positive > 0) return `${tagged} ${messages} tagged so far, ${positive} positive.`;
  return `${tagged} ${messages} tagged so far.`;
}

export function themeLine(theme: string | null, count: number) {
  if (!theme || count <= 0) return null;
  const mentions = count === 1 ? "mention" : "mentions";
  return `Early theme spotted: ${theme} (${count} ${mentions}).`;
}

export function leadingTheme(counts: { theme: string; count: number }[]) {
  const ranked = counts
    .filter((item) => item.theme && item.theme !== "positive feedback" && item.count > 0)
    .sort((left, right) => right.count - left.count || left.theme.localeCompare(right.theme));
  return ranked[0] ?? null;
}

export function blankJob(id: string, total: number, alreadyTagged = 0): JobView {
  const processed = Math.min(total, alreadyTagged);
  const status: JobStatus = alreadyTagged >= total && total > 0 ? "checking" : "tagging";
  return {
    id,
    status: total === 0 ? "reading" : status,
    step: stepText(total === 0 ? "reading" : status, processed, total),
    processed,
    total,
    tagged: alreadyTagged,
    negative: 0,
    neutral: 0,
    positive: 0,
    theme: null,
    themeCount: 0,
    quotes: [],
    estimateSeconds: estimateSeconds(total, alreadyTagged),
    error: null,
    percent: barPercent(total === 0 ? "reading" : status, processed, total),
  };
}

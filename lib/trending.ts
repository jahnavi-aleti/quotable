export type TrendRow = {
  theme: string;
  thisWeek: number;
  lastWeek: number;
  change: number;
  changeLabel: string;
  sentiment: string;
  weekly: number[];
};

function addDays(iso: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekBuckets(end: string, count: number) {
  const buckets: { start: string; end: string }[] = [];
  let cursor = end;
  for (let index = 0; index < count; index += 1) {
    const start = addDays(cursor, -6);
    buckets.unshift({ start, end: cursor });
    cursor = addDays(start, -1);
  }
  return buckets;
}

export function sentimentLabel(counts: { negative: number; neutral: number; positive: number }) {
  const total = counts.negative + counts.neutral + counts.positive;
  if (total === 0) return "Mixed";
  if (counts.negative === 0 && counts.positive > 0) return "Positive";
  if (counts.positive === 0 && counts.negative > 0) return "Negative";
  if (counts.positive / total >= 0.6 && counts.positive > counts.negative) return "Mostly positive";
  if (counts.negative / total >= 0.6 && counts.negative > counts.positive) return "Mostly negative";
  return "Mixed";
}

export function changeLabel(current: number, previous: number) {
  if (previous === 0 && current > 0) return "New";
  if (previous === 0) return "0";
  const delta = current - previous;
  const percent = Math.round((delta / previous) * 100);
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta} (${sign}${percent}%)`;
}

export function buildTrends(
  rows: { theme: string; sentiment: string; date: string }[],
  end: string,
  comparison?: { current: { start: string; end: string }; previous: { start: string; end: string } },
) {
  const weeks = comparison
    ? rangeBuckets(comparison.previous.start, comparison.current.end, 6)
    : weekBuckets(end, 6);
  const byTheme = new Map<string, { sentiment: string; date: string }[]>();
  for (const row of rows) {
    if (!row.theme || row.theme === "positive feedback") continue;
    const list = byTheme.get(row.theme) ?? [];
    list.push(row);
    byTheme.set(row.theme, list);
  }

  const rising: TrendRow[] = [];
  const current = comparison?.current ?? weeks.at(-1);
  const previous = comparison?.previous ?? weeks.at(-2);
  if (!current || !previous) return emptyTrends();

  for (const [theme, items] of byTheme) {
    const weekly = weeks.map(
      (week) => items.filter((item) => item.date >= week.start && item.date <= week.end).length,
    );
    const thisWeek = items.filter((item) => item.date >= current.start && item.date <= current.end).length;
    const lastWeek = items.filter((item) => item.date >= previous.start && item.date <= previous.end).length;
    const thisWeekItems = items.filter((item) => item.date >= current.start && item.date <= current.end);
    const sentimentItems =
      thisWeek > 0
        ? thisWeekItems
        : items.filter((item) => item.date >= previous.start && item.date <= previous.end);
    const counts = { negative: 0, neutral: 0, positive: 0 };
    for (const item of sentimentItems) {
      if (item.sentiment === "negative" || item.sentiment === "neutral" || item.sentiment === "positive") {
        counts[item.sentiment] += 1;
      }
    }
    rising.push({
      theme,
      thisWeek,
      lastWeek,
      change: thisWeek - lastWeek,
      changeLabel: changeLabel(thisWeek, lastWeek),
      sentiment: sentimentLabel(counts),
      weekly,
    });
  }

  const ranked = rising
    .filter((row) => row.thisWeek >= 3 && row.change > 0)
    .sort((left, right) => right.change - left.change || right.thisWeek - left.thisWeek || left.theme.localeCompare(right.theme));
  const falling = rising
    .filter(
      (row) =>
        row.change < 0 &&
        row.lastWeek >= 3 &&
        (row.sentiment === "Positive" || row.sentiment === "Mostly positive"),
    )
    .sort((left, right) => left.change - right.change || right.lastWeek - left.lastWeek || left.theme.localeCompare(right.theme));

  return {
    problems: ranked.filter((row) => row.sentiment === "Negative" || row.sentiment === "Mostly negative"),
    strengths: ranked.filter((row) => row.sentiment === "Positive" || row.sentiment === "Mostly positive"),
    fallingStrengths: falling,
    currentLabel: comparison ? "Later half" : "This week",
    previousLabel: comparison ? "Earlier half" : "Last week",
  };
}

function emptyTrends() {
  return {
    problems: [],
    strengths: [],
    fallingStrengths: [],
    currentLabel: "This week",
    previousLabel: "Last week",
  };
}

function rangeBuckets(start: string, end: string, count: number) {
  const matchStart = /^(\d{4})-(\d{2})-(\d{2})/.exec(start);
  const matchEnd = /^(\d{4})-(\d{2})-(\d{2})/.exec(end);
  if (!matchStart || !matchEnd) return weekBuckets(end, count);
  const first = Date.UTC(Number(matchStart[1]), Number(matchStart[2]) - 1, Number(matchStart[3]));
  const last = Date.UTC(Number(matchEnd[1]), Number(matchEnd[2]) - 1, Number(matchEnd[3]));
  const span = Math.round((last - first) / 86_400_000) + 1;
  const size = Math.max(1, Math.ceil(span / count));
  const buckets: { start: string; end: string }[] = [];
  let cursor = start;
  while (cursor <= end && buckets.length < count) {
    const bucketEnd = addDays(cursor, size - 1);
    const capped = bucketEnd > end ? end : bucketEnd;
    buckets.push({ start: cursor, end: capped });
    cursor = addDays(capped, 1);
  }
  return buckets;
}

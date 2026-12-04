export type TaggedReview = {
  id: string;
  theme: string;
  severity: string;
  sentiment: string;
  quote?: string;
  date?: string;
};

export type ThemeTrend = "new" | "rising" | "flat" | "falling";

export type ThemeGroup = {
  theme: string;
  reviews: number;
  users: number;
  severity: string;
  sentiment: string;
  quotes: string[];
  trend: ThemeTrend;
};

const SEVERITY_ORDER = ["high", "medium", "low"];
const SENTIMENT_ORDER = ["negative", "neutral", "positive"];

function mostCommon(values: string[], order: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((left, right) => {
    if (right[1] !== left[1]) return right[1] - left[1];
    return order.indexOf(left[0]) - order.indexOf(right[0]);
  })[0][0];
}

export function trendFor(current: number, previous: number): ThemeTrend {
  if (current > 0 && previous === 0) return "new";
  if (current > previous) return "rising";
  if (current < previous) return "falling";
  return "flat";
}

export function groupThemes(
  rows: TaggedReview[],
  previousCounts: Map<string, number> = new Map(),
) {
  const seen = new Set<string>();
  const byTheme = new Map<string, TaggedReview[]>();

  for (const row of rows) {
    const key = `${row.id}\n${row.theme}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const group = byTheme.get(row.theme) ?? [];
    group.push(row);
    byTheme.set(row.theme, group);
  }

  const groups: ThemeGroup[] = [...byTheme.entries()].map(([theme, items]) => {
    return {
      theme,
      reviews: items.length,
      severity: mostCommon(
        items.map((item) => item.severity),
        SEVERITY_ORDER,
      ),
      sentiment: mostCommon(
        items.map((item) => item.sentiment),
        SENTIMENT_ORDER,
      ),
      quotes: [
        ...new Set(
          items
            .map((item) => item.quote?.trim() ?? "")
            .filter((quote) => quote.length > 0),
        ),
      ],
      users: items.length,
      trend: trendFor(items.length, previousCounts.get(theme) ?? 0),
    };
  });

  const byCommon = (left: ThemeGroup, right: ThemeGroup) =>
    right.reviews - left.reviews || left.theme.localeCompare(right.theme);

  return {
    issues: groups.filter((group) => group.sentiment !== "positive").sort(byCommon),
    working: groups.filter((group) => group.sentiment === "positive").sort(byCommon),
  };
}

export type BoardFilters = {
  source: string;
  from: string;
  to: string;
  date: "this-week" | "last-week" | "all" | "range";
  userType: string;
};

export type BoardMessage = {
  id: string;
  date: string;
  source: string;
  userType: string | null;
};

export type BoardTag = {
  id: string;
  theme: string;
  severity: string;
  sentiment: string;
  quote: string;
};

const SENTIMENT_ORDER = ["negative", "neutral", "positive"];

function addDays(iso: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function mostCommonSentiment(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((left, right) => {
    if (right[1] !== left[1]) return right[1] - left[1];
    return SENTIMENT_ORDER.indexOf(left[0]) - SENTIMENT_ORDER.indexOf(right[0]);
  })[0][0];
}

function inWindow(date: string, window: { start: string; end: string }) {
  return date >= window.start && date <= window.end;
}

function isDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function daysBetween(start: string, end: string) {
  const first = Date.parse(`${start}T00:00:00Z`);
  const second = Date.parse(`${end}T00:00:00Z`);
  return Math.round((second - first) / 86_400_000);
}

export function boardWindows(
  newest: string,
  oldest: string,
  date: BoardFilters["date"],
  from: string,
  to: string,
) {
  const weekStart = addDays(newest, -6);
  const lastEnd = addDays(weekStart, -1);
  const lastStart = addDays(lastEnd, -6);
  const selected =
    date === "all"
      ? { start: oldest, end: newest }
      : date === "last-week"
        ? { start: lastStart, end: lastEnd }
        : date === "range" && isDate(from) && isDate(to)
          ? from <= to
            ? { start: from, end: to }
            : { start: to, end: from }
          : { start: weekStart, end: newest };
  const coversAll = selected.start <= oldest && selected.end >= newest;
  const length = daysBetween(selected.start, selected.end) + 1;
  const span = daysBetween(oldest, newest) + 1;
  const halves = coversAll && span > 14 ? halfWindows(oldest, newest) : null;
  return {
    selected,
    coversAll,
    trendCurrent: halves?.current ?? { start: weekStart, end: newest },
    trendPrevious: halves?.previous ?? (coversAll
      ? { start: lastStart, end: lastEnd }
      : {
          start: addDays(selected.start, -length),
          end: addDays(selected.start, -1),
        }),
    compareHalves: halves !== null,
    isThisWeek: selected.start === weekStart && selected.end === newest,
  };
}

function halfWindows(oldest: string, newest: string) {
  const span = daysBetween(oldest, newest) + 1;
  const laterDays = Math.ceil(span / 2);
  const laterStart = addDays(newest, -(laterDays - 1));
  return {
    current: { start: laterStart, end: newest },
    previous: { start: oldest, end: addDays(laterStart, -1) },
  };
}

export function selectBoard(
  messages: BoardMessage[],
  tags: BoardTag[],
  filters: BoardFilters,
) {
  const dated = messages.filter((message) => message.date);
  const dates = dated.map((message) => message.date).sort();
  const newest = dates.at(-1) ?? "2026-12-03";
  const oldest = dates[0] ?? newest;
  const windows = boardWindows(newest, oldest, filters.date, filters.from, filters.to);
  const coversAll = windows.coversAll;
  const matchesIdentity = (message: BoardMessage) => {
    if (filters.source && message.source !== filters.source) return false;
    if (filters.userType === "unset") return !message.userType;
    if (filters.userType && message.userType !== filters.userType) return false;
    return true;
  };
  const eligible = dated.filter(matchesIdentity);
  const idsIn = (window: { start: string; end: string }) =>
    new Set(
      eligible
        .filter((message) => inWindow(message.date, window))
        .map((message) => message.id),
    );
  const selectedIds = idsIn(windows.selected);
  const trendPreviousIds = idsIn(windows.trendPrevious);
  const byId = new Map(eligible.map((message) => [message.id, message]));
  const selectedTags = tags.filter((tag) => selectedIds.has(tag.id));
  const sentimentByMessage = new Map<string, string[]>();
  for (const tag of selectedTags) {
    const list = sentimentByMessage.get(tag.id) ?? [];
    list.push(tag.sentiment);
    sentimentByMessage.set(tag.id, list);
  }
  const sentiment = { negative: 0, neutral: 0, positive: 0 };
  for (const values of sentimentByMessage.values()) {
    const chosen = mostCommonSentiment(values);
    if (chosen === "negative" || chosen === "neutral" || chosen === "positive") {
      sentiment[chosen] += 1;
    }
  }

  const countsFor = (ids: Set<string>) => {
    const seen = new Set<string>();
    const counts = new Map<string, number>();
    for (const tag of tags) {
      if (!ids.has(tag.id)) continue;
      const key = `${tag.id}\n${tag.theme}`;
      if (seen.has(key)) continue;
      seen.add(key);
      counts.set(tag.theme, (counts.get(tag.theme) ?? 0) + 1);
    }
    return counts;
  };

  return {
    windows,
    rows: selectedTags.flatMap((tag) => {
      const message = byId.get(tag.id);
      return message ? [{ ...tag, date: message.date }] : [];
    }),
    previousCounts: countsFor(trendPreviousIds),
    currentTrendCounts: coversAll ? countsFor(idsIn(windows.trendCurrent)) : null,
    sentiment,
    messageCount: sentimentByMessage.size,
  };
}

import assert from "node:assert/strict";
import test from "node:test";
import { buildTrends, changeLabel } from "./trending.ts";

test("change shows a count and percent, and New only when last week is zero", () => {
  assert.equal(changeLabel(9, 3), "+6 (+200%)");
  assert.equal(changeLabel(10, 0), "New");
  assert.equal(changeLabel(2, 5), "-3 (-60%)");
});

test("trending ranks by increase and keeps problems and strengths apart", () => {
  const rows = [
    ...Array.from({ length: 9 }, (_, index) => ({
      theme: "mobile checkout failure",
      sentiment: "negative",
      date: "2026-12-02",
    })),
    ...Array.from({ length: 3 }, () => ({
      theme: "mobile checkout failure",
      sentiment: "negative",
      date: "2026-11-24",
    })),
    ...Array.from({ length: 10 }, () => ({
      theme: "online banking",
      sentiment: "positive",
      date: "2026-12-02",
    })),
    ...Array.from({ length: 8 }, () => ({
      theme: "customer support",
      sentiment: "positive",
      date: "2026-12-01",
    })),
    { theme: "customer support", sentiment: "negative", date: "2026-12-01" },
    { theme: "one off", sentiment: "negative", date: "2026-12-02" },
    { theme: "positive feedback", sentiment: "positive", date: "2026-12-02" },
  ];

  const trends = buildTrends(rows, "2026-12-02");
  assert.equal(trends.problems[0].theme, "mobile checkout failure");
  assert.equal(trends.problems[0].thisWeek, 9);
  assert.equal(trends.problems[0].lastWeek, 3);
  assert.equal(trends.problems[0].changeLabel, "+6 (+200%)");
  assert.equal(trends.problems[0].sentiment, "Negative");
  assert.equal(trends.problems.some((row) => row.theme === "one off"), false);
  assert.equal(trends.strengths[0].theme, "online banking");
  assert.equal(trends.strengths[0].changeLabel, "New");
  assert.equal(trends.strengths[0].sentiment, "Positive");
  assert.equal(trends.strengths.find((row) => row.theme === "customer support")?.sentiment, "Mostly positive");
  assert.equal(trends.strengths.some((row) => row.theme === "positive feedback"), false);
});

test("a positive theme that dropped is listed as a falling strength", () => {
  const rows = [
    ...Array.from({ length: 12 }, () => ({
      theme: "easy to use",
      sentiment: "positive",
      date: "2026-11-24",
    })),
    ...Array.from({ length: 4 }, () => ({
      theme: "easy to use",
      sentiment: "positive",
      date: "2026-12-02",
    })),
    ...Array.from({ length: 2 }, () => ({
      theme: "one compliment",
      sentiment: "positive",
      date: "2026-11-24",
    })),
  ];
  const trends = buildTrends(rows, "2026-12-02");
  assert.equal(trends.fallingStrengths[0].theme, "easy to use");
  assert.equal(trends.fallingStrengths[0].thisWeek, 4);
  assert.equal(trends.fallingStrengths[0].lastWeek, 12);
  assert.equal(trends.fallingStrengths[0].changeLabel, "-8 (-67%)");
  assert.equal(trends.fallingStrengths[0].sentiment, "Positive");
  assert.equal(trends.fallingStrengths.some((row) => row.theme === "one compliment"), false);
  assert.equal(trends.strengths.some((row) => row.theme === "easy to use"), false);
});

test("a long file does not reuse the last-week counts", () => {
  const rows = [
    ...Array.from({ length: 8 }, () => ({
      theme: "slow app",
      sentiment: "negative",
      date: "2023-07-10",
    })),
    ...Array.from({ length: 20 }, () => ({
      theme: "slow app",
      sentiment: "negative",
      date: "2023-09-28",
    })),
  ];
  const week = buildTrends(rows, "2023-09-30");
  const halves = buildTrends(rows, "2023-09-30", {
    current: { start: "2023-08-16", end: "2023-09-30" },
    previous: { start: "2023-07-01", end: "2023-08-15" },
  });
  assert.equal(week.problems[0]?.thisWeek, 20);
  assert.equal(week.problems[0]?.lastWeek, 0);
  assert.equal(halves.problems[0]?.thisWeek, 20);
  assert.equal(halves.problems[0]?.lastWeek, 8);
  assert.equal(halves.currentLabel, "Later half");
});

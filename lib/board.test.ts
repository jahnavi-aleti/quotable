import assert from "node:assert/strict";
import test from "node:test";
import { boardWindows, selectBoard } from "./board.ts";

test("an empty date filter is the seven days ending on the newest message", () => {
  const windows = boardWindows("2026-12-02", "2026-11-15", "this-week", "", "");
  assert.equal(windows.selected.start, "2026-11-26");
  assert.equal(windows.selected.end, "2026-12-02");
  assert.equal(windows.trendPrevious.end, "2026-11-25");
  assert.equal(windows.isThisWeek, true);
});

test("the full file compares its two halves, not the last seven days", () => {
  const windows = boardWindows("2023-09-30", "2023-07-01", "all", "", "");
  assert.equal(windows.compareHalves, true);
  assert.equal(windows.trendCurrent.end, "2023-09-30");
  assert.notEqual(windows.trendCurrent.start, "2023-09-24");
  assert.ok(windows.trendPrevious.end < windows.trendCurrent.start);
});

test("a chosen date range keeps only those days", () => {
  const selected = selectBoard(
    [
      { id: "a", date: "2026-12-02", source: "app store", userType: null },
      { id: "b", date: "2026-12-01", source: "app store", userType: null },
      { id: "c", date: "2026-11-20", source: "app store", userType: null },
    ],
    [
      { id: "a", theme: "slow app", severity: "low", sentiment: "negative", quote: "slow" },
      { id: "b", theme: "positive feedback", severity: "low", sentiment: "positive", quote: "good" },
      { id: "c", theme: "slow app", severity: "low", sentiment: "negative", quote: "old" },
    ],
    { source: "", from: "2026-12-01", to: "2026-12-02", date: "range", userType: "" },
  );
  assert.equal(selected.messageCount, 2);
  assert.equal(selected.sentiment.negative, 1);
  assert.equal(selected.sentiment.positive, 1);
  assert.equal(selected.windows.isThisWeek, false);
});

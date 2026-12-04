import assert from "node:assert/strict";
import test from "node:test";
import { groupThemes } from "./group-themes.ts";

test("groups reviews and ranks the most common issue first", () => {
  const grouped = groupThemes([
    { id: "a", theme: "slow app", severity: "low", sentiment: "negative", quote: "so slow" },
    { id: "b", theme: "slow app", severity: "low", sentiment: "negative", quote: "takes forever" },
    { id: "c", theme: "slow app", severity: "medium", sentiment: "negative", quote: "so slow" },
    { id: "d", theme: "duplicate charge", severity: "high", sentiment: "negative", quote: "charged twice" },
    { id: "d", theme: "duplicate charge", severity: "high", sentiment: "negative", quote: "charged twice" },
    { id: "e", theme: "positive feedback", severity: "low", sentiment: "positive", quote: "love it" },
  ]);

  assert.equal(grouped.issues[0].theme, "slow app");
  assert.equal(grouped.issues[0].reviews, 3);
  assert.equal(grouped.issues[0].users, 3);
  assert.equal(grouped.issues[0].severity, "low");
  assert.equal(grouped.issues[0].trend, "new");
  assert.deepEqual(grouped.issues[0].quotes, ["so slow", "takes forever"]);
  assert.equal(grouped.issues[1].theme, "duplicate charge");
  assert.equal(grouped.issues[1].reviews, 1);
  assert.deepEqual(grouped.issues[1].quotes, ["charged twice"]);
  assert.deepEqual(
    grouped.working.map((group) => group.theme),
    ["positive feedback"],
  );
});

test("trend compares this window with the previous one", () => {
  const grouped = groupThemes(
    [
      { id: "a", theme: "slow app", severity: "low", sentiment: "negative" },
      { id: "b", theme: "slow app", severity: "low", sentiment: "negative" },
    ],
    new Map([["slow app", 2]]),
  );
  assert.equal(grouped.issues[0].trend, "flat");
});

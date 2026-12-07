import assert from "node:assert/strict";
import test from "node:test";
import {
  barPercent,
  estimateSeconds,
  findingLine,
  leadingTheme,
  stepText,
  themeLine,
} from "./job-progress.ts";
import { partitionFeedback } from "./merge-feedback.ts";

test("a 48-message file estimates about 40 seconds", () => {
  assert.equal(estimateSeconds(48), 40);
  assert.equal(estimateSeconds(48, 48), 5);
  assert.equal(estimateSeconds(48, 36), 10);
});

test("steps name the work and the counts", () => {
  assert.equal(stepText("reading", 48, 48), "Reading file, 48 of 48 rows");
  assert.equal(stepText("tagging", 30, 48), "Tagging messages, 30 of 48");
  assert.equal(stepText("checking", 48, 48), "Checking quotes");
  assert.equal(stepText("ranking", 48, 48), "Ranking themes");
  assert.equal(barPercent("tagging", 30, 48), 8 + Math.round((30 / 48) * 72));
  assert.equal(barPercent("done", 48, 48), 100);
});

test("findings use this file, and the catch-all praise bucket is not a theme", () => {
  assert.equal(findingLine(12, 9, 3), "12 messages tagged so far, 9 negative.");
  assert.equal(
    themeLine("mobile checkout failure", 4),
    "Early theme spotted: mobile checkout failure (4 mentions).",
  );
  assert.equal(
    leadingTheme([
      { theme: "positive feedback", count: 20 },
      { theme: "mobile checkout failure", count: 4 },
      { theme: "slow app", count: 2 },
    ])?.theme,
    "mobile checkout failure",
  );
});

test("the same message text is kept so it does not need tagging again", () => {
  const parts = partitionFeedback(
    [
      { id: "a", text: "same" },
      { id: "b", text: "old" },
      { id: "c", text: "gone" },
    ],
    [
      { id: "a", text: "same" },
      { id: "b", text: "new" },
      { id: "d", text: "fresh" },
    ],
  );
  assert.deepEqual(parts.keep, ["a"]);
  assert.deepEqual(parts.replace, ["b"]);
  assert.deepEqual(parts.insert, ["d"]);
  assert.deepEqual(parts.remove, ["c"]);
});

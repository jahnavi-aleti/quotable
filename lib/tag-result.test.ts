import assert from "node:assert/strict";
import test from "node:test";
import { estimateTagCostUsd, parseTagPayload, verifyQuote } from "./tag-result.ts";

test("a quote counts only when it is copied from the review", () => {
  const message = "The button just spins.";
  assert.equal(verifyQuote(message, "button just spins"), true);
  assert.equal(verifyQuote(message, "The app crashed"), false);
  assert.equal(verifyQuote(message, "   "), false);
  assert.equal(verifyQuote("Line one.\nLine two.", "Line one. Line two."), true);
});

test("cost estimate uses token counts", () => {
  assert.equal(estimateTagCostUsd(1_000_000, 0), 0.15);
  assert.equal(estimateTagCostUsd(0, 1_000_000), 0.6);
});

test("a tag with a made-up quote is kept and marked unverified", () => {
  const messages = new Map([["m1", "I got charged twice."]]);
  const result = parseTagPayload(
    {
      tags: [
        {
          id: "m1",
          theme: "Duplicate Charge",
          severity: "high",
          sentiment: "negative",
          quote: "they stole my money",
        },
      ],
    },
    messages,
  );

  assert.equal(result.tags.length, 1);
  assert.equal(result.tags[0].theme, "duplicate charge");
  assert.equal(result.tags[0].quoteVerified, false);
  assert.equal(result.rejected.length, 0);
});

test("bad severity is rejected", () => {
  const messages = new Map([["m1", "Login code never arrives."]]);
  const result = parseTagPayload(
    {
      tags: [
        {
          id: "m1",
          theme: "login/verification",
          severity: "urgent",
          sentiment: "negative",
          quote: "never arrives",
        },
      ],
    },
    messages,
  );
  assert.equal(result.tags.length, 0);
  assert.equal(result.rejected[0].reason, "Severity must be high, medium, or low.");
});

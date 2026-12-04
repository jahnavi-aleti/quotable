import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMessageDate,
  messageNumbers,
  parseStoryDraft,
  sharedPattern,
  storyConfidence,
  storyMarkdown,
} from "./theme-detail.ts";

test("message numbers follow date order across the whole set", () => {
  const numbers = messageNumbers([
    { id: "c", date: "2026-12-01" },
    { id: "a", date: "2026-11-28" },
    { id: "b", date: "2026-11-29" },
  ]);
  assert.equal(numbers.get("a"), 1);
  assert.equal(numbers.get("b"), 2);
  assert.equal(numbers.get("c"), 3);
  assert.equal(formatMessageDate("2026-11-28"), "Nov 28, 2026");
  assert.equal(
    sharedPattern([
      "Please add iPhone Duo support.",
      "Please optimize for iPhone Duo.",
    ]),
    "Repeated in the quotes: iphone duo.",
  );
});

test("story file tells what to change and cites only known messages", () => {
  const draft = parseStoryDraft(
    {
      title: "Mobile checkout never finishes",
      finding:
        "Payment works on a laptop. On a phone, checkout spins or crashes after the zip code (1, 8), and the card is never confirmed (2).",
      story:
        "As a shopper on a phone, I want checkout to confirm my card after I enter the zip code, so that I know the order went through.",
      criteria: [
        "Phone checkout shows a clear success or failure after the zip code (1, 8).",
        "The confirmation matches what the bank did (2).",
      ],
    },
    [1, 2, 8],
  );
  assert.ok(draft);
  const markdown = storyMarkdown({
    shown: 3,
    total: 8,
    numbers: [1, 2, 8],
    draft,
    confidence: storyConfidence([
      { source: "app store" },
      { source: "app store" },
      { source: "app store" },
    ]),
  });

  assert.match(markdown, /^# Mobile checkout never finishes/);
  assert.match(markdown, /3 of 8 messages\. Sources: 1, 2, 8\./);
  assert.match(markdown, /## Story\nAs a shopper on a phone, I want/);
  assert.match(markdown, /## Acceptance criteria\n- Phone checkout/);
  assert.match(
    markdown,
    /Medium: 3 messages, one source \(app store\)\. No device or OS data yet\./,
  );
  assert.equal(
    parseStoryDraft(
      {
        title: "Made up",
        finding: "The app crashes on Android (9).",
        story: "As a shopper, I want a fix, so that checkout works.",
        criteria: ["Checkout works (9)."],
      },
      [1, 2, 8],
    ),
    null,
  );
});

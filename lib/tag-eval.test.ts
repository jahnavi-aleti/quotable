import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTag } from "./tag-normalize.ts";

const CASES: { text: string; theme: string; sentiment: string; expectTheme: string; expectSentiment: string }[] = [
  {
    text: "I can't send money. The button just fails.",
    theme: "cannot send money",
    sentiment: "positive",
    expectTheme: "cannot send money",
    expectSentiment: "negative",
  },
  {
    text: "So easy to send money internationally. I can’t imagine going back.",
    theme: "cannot send money",
    sentiment: "positive",
    expectTheme: "fast transfers",
    expectSentiment: "positive",
  },
  {
    text: "They charged me twice for the same order.",
    theme: "duplicate charge",
    sentiment: "negative",
    expectTheme: "duplicate charge",
    expectSentiment: "negative",
  },
  {
    text: "Great app",
    theme: "positive feedback",
    sentiment: "positive",
    expectTheme: "positive feedback",
    expectSentiment: "positive",
  },
  {
    text: "They're horrible.",
    theme: "unclear",
    sentiment: "negative",
    expectTheme: "unclear",
    expectSentiment: "negative",
  },
  {
    text: "The exchange rates are a ripoff.",
    theme: "fees and exchange rates",
    sentiment: "negative",
    expectTheme: "fees and exchange rates",
    expectSentiment: "negative",
  },
  {
    text: "Exchange rates are great and I love them.",
    theme: "fees and exchange rates",
    sentiment: "positive",
    expectTheme: "good exchange rates",
    expectSentiment: "positive",
  },
  {
    text: "Customer support answered in minutes.",
    theme: "positive feedback",
    sentiment: "positive",
    expectTheme: "customer support",
    expectSentiment: "positive",
  },
  {
    text: "Support never answers and I can't get help.",
    theme: "customer protection",
    sentiment: "negative",
    expectTheme: "customer protection",
    expectSentiment: "negative",
  },
  {
    text: "They closed my account and are holding my money.",
    theme: "account closed",
    sentiment: "negative",
    expectTheme: "account closed",
    expectSentiment: "negative",
  },
  {
    text: "Love this online bank.",
    theme: "positive feedback",
    sentiment: "positive",
    expectTheme: "online banking",
    expectSentiment: "positive",
  },
  {
    text: "The app is so slow it takes a minute to open.",
    theme: "slow app",
    sentiment: "negative",
    expectTheme: "slow app",
    expectSentiment: "negative",
  },
  {
    text: "Mobile checkout spins and never finishes.",
    theme: "mobile checkout failure",
    sentiment: "negative",
    expectTheme: "mobile checkout failure",
    expectSentiment: "negative",
  },
  {
    text: "It said the payment failed but my bank shows the charge.",
    theme: "charged but shown as failed",
    sentiment: "negative",
    expectTheme: "charged but shown as failed",
    expectSentiment: "negative",
  },
  {
    text: "My refund is still pending after nine days.",
    theme: "refund pending",
    sentiment: "negative",
    expectTheme: "refund pending",
    expectSentiment: "negative",
  },
  {
    text: "I can't log in. Verification keeps looping.",
    theme: "login/verification",
    sentiment: "negative",
    expectTheme: "login/verification",
    expectSentiment: "negative",
  },
  {
    text: "The redesign filled the home screen with ads.",
    theme: "app redesign",
    sentiment: "negative",
    expectTheme: "app redesign",
    expectSentiment: "negative",
  },
  {
    text: "The app still hasn't been updated for iPhone Duo.",
    theme: "iphone layout",
    sentiment: "negative",
    expectTheme: "iphone layout",
    expectSentiment: "negative",
  },
  {
    text: "Bs app. Trash.",
    theme: "unclear",
    sentiment: "negative",
    expectTheme: "unclear",
    expectSentiment: "negative",
  },
  {
    text: "Beware. I sent the money and they took a total higher than the transfer. My money is stuck.",
    theme: "cannot send money",
    sentiment: "positive",
    expectTheme: "cannot send money",
    expectSentiment: "negative",
  },
];

test("20-item tag evaluation keeps complaint themes negative", () => {
  assert.equal(CASES.length, 20);
  for (const item of CASES) {
    const result = normalizeTag({ theme: item.theme, sentiment: item.sentiment, text: item.text });
    assert.deepEqual(
      result,
      { theme: item.expectTheme, sentiment: item.expectSentiment },
      item.text,
    );
  }
});

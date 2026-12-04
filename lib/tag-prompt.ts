export const STARTER_THEMES = [
  "mobile checkout failure",
  "charged but shown as failed",
  "duplicate charge",
  "refund pending",
  "login/verification",
  "slow app",
  "positive feedback",
  "iphone layout",
  "app redesign",
  "account closed",
  "cannot send money",
  "fees and exchange rates",
  "customer protection",
  "unclear",
] as const;

export function tagPrompt(reviews: { id: string; text: string }[]) {
  return `Tag each payments-app review. Use only the review text. Do not infer facts that are not written.

quote must be copied exactly from that review, including spelling. Copy a short span, not a paraphrase.
Use "unclear" only when the review does not say what is wrong. Keep those reviews. Short insults with no detail stay unclear, such as "Bs app. Trash." or "Jokes. NG".
A review that names a problem is not unclear. Reuse one of these theme names when it means the same thing: ${STARTER_THEMES.join("; ")}.
A phone-size or Duo layout complaint is "iphone layout". A new look, dark mode, ads, or moved buttons is "app redesign". A closed or frozen account, or money the company is holding, is "account closed". Being unable to send or add money is "cannot send money". Fees, exchange rates, or international transfer cost is "fees and exchange rates". Missing buyer protection or a hard dispute is "customer protection". Praise with no complaint is "positive feedback".
You may add a new short theme name when none of those fit. Merge near-duplicates into one name.
Severity: high = blocks payment or loses money; medium = confusing or delayed; low = minor annoyance.
Sentiment is negative, neutral, or positive.

Reply with one JSON object only, no markdown:
{"tags":[{"id":"","theme":"","severity":"high","sentiment":"negative","quote":""}]}

Reviews:
${reviews.map((review) => `id: ${review.id}\ntext: ${review.text}`).join("\n\n")}`;
}

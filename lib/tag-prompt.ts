export const STARTER_THEMES = [
  "mobile checkout failure",
  "charged but shown as failed",
  "duplicate charge",
  "refund pending",
  "login/verification",
  "slow app",
  "iphone layout",
  "app redesign",
  "account closed",
  "cannot send money",
  "fees and exchange rates",
  "customer protection",
  "unclear",
] as const;

const PRAISE_THEMES: [RegExp, string][] = [
  [/exchange|currenc|forex/i, "good exchange rates"],
  [/\bfees?\b|no cost|affordab/i, "low fees"],
  [/transfer|sending money|send money/i, "fast transfers"],
  [/support|customer service|\bservice\b|servicio|helpful|aptarnav/i, "customer support"],
  [/travel|\bcard\b/i, "travel card"],
  [/easy|\bease\b|simple|intuitiv|sencill|f[aá]cil|łatw|user friendly|uncomplicated|easiest/i, "easy to use"],
  [/flawless|reliable|never had an issue/i, "reliable"],
  [/fast|instant|quick|speed|r[aá]pid/i, "fast transfers"],
  [/secur|safe\b|seguro/i, "security"],
  [/\binternational\b|\bglobal\b/i, "international banking"],
  [/\bbanks?\b|banking|bankas/i, "online banking"],
];

export function praiseTheme(text: string) {
  for (const [pattern, theme] of PRAISE_THEMES) {
    if (pattern.test(text)) return theme;
  }
  return null;
}

export function tagPrompt(reviews: { id: string; text: string }[]) {
  return `Tag each payments-app review. Use only the review text. Do not infer facts that are not written.

quote must be copied exactly from that review, including spelling. Copy a short span, not a paraphrase.
The stored theme list is only a set of examples, not a complete list. If the review names something those examples do not cover, create a new short theme name of 2 to 4 words. Do not stretch an example to fit.
Reuse an example only when it is the same thing: ${STARTER_THEMES.join("; ")}.
Use "unclear" only for a short complaint that does not say what is wrong, such as "Bs app. Trash." or "They're horrible."
Use "positive feedback" only for praise that does not say what they like, such as "Great app", "Love it", or "Good".
If the review names a feature, a screen, a fee, a transfer, a card, support, a country, or the bank, that name is the theme. Sentiment for that praise is positive and severity is low. Do not put it in "positive feedback" or "unclear".
A phone-size or Duo layout complaint is "iphone layout". A new look, dark mode, ads, or moved buttons is "app redesign". A closed or frozen account, or money the company is holding, is "account closed". Being unable to send or add money is "cannot send money". Praise for sending or transferring easily is not "cannot send money". A complaint about fees, exchange rates, or international transfer cost is "fees and exchange rates". Praise of a low fee or a good rate is not that theme. Missing buyer protection or a hard dispute is "customer protection".
Merge near-duplicates into one name.
Severity for a problem: high = blocks payment or loses money; medium = confusing or delayed; low = minor annoyance.
Sentiment is negative, neutral, or positive.

Reply with one JSON object only, no markdown:
{"tags":[{"id":"","theme":"","severity":"high","sentiment":"negative","quote":""}]}

Reviews:
${reviews.map((review) => `id: ${review.id}\ntext: ${review.text}`).join("\n\n")}`;
}

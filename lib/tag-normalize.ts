import { praiseTheme } from "./tag-prompt.ts";

export const COMPLAINT_THEMES = new Set([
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
]);

const FAILURE =
  /\b(?:cannot|can(?:'|’)t)\s+(?:send|transfer|add|log|get|use|open|access|pay|move|withdraw|receive)\b|\bunable\b|\bwon(?:'|’)t\b|\bfail(?:ed|ure|s)?\b|\bstuck\b|\bbeware\b|\bholding\b|\bclosed\b|\bfrozen\b|\bfreeze\b|\bpending\b|charged twice|doesn(?:'|’)t work|not working|took a total|pas moyen/i;

export function normalizeTag(input: { theme: string; sentiment: string; text: string }): {
  theme: string;
  sentiment: "negative" | "neutral" | "positive";
} {
  const text = input.text;
  let theme = input.theme.trim().toLowerCase();
  let sentiment: "negative" | "neutral" | "positive" =
    input.sentiment === "negative" || input.sentiment === "positive" ? input.sentiment : "neutral";
  const failure = FAILURE.test(text);
  const named = praiseTheme(text);

  if ((theme === "positive feedback" || theme === "unclear") && named && !failure) {
    return { theme: named, sentiment: "positive" };
  }

  if (theme === "cannot send money" && !failure) {
    return { theme: named ?? "fast transfers", sentiment: "positive" };
  }

  if (COMPLAINT_THEMES.has(theme) && sentiment === "positive" && !failure) {
    return { theme: named ?? "positive feedback", sentiment: "positive" };
  }

  if (COMPLAINT_THEMES.has(theme) && sentiment === "positive" && failure) {
    return { theme, sentiment: "negative" };
  }

  return { theme, sentiment };
}

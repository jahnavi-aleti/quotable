import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { STORY_MODEL } from "@/lib/models";
import { getServiceClient } from "@/lib/supabase-admin";
import {
  messageNumbers,
  parseStoryDraft,
  severityLabel,
  sharedPattern,
  storyConfidence,
  storyMarkdown,
  storySlug,
  type ThemeMessage,
} from "@/lib/theme-detail";

const SEVERITY_ORDER = ["high", "medium", "low"];

export type ThemeDetail = {
  theme: string;
  shown: number;
  total: number;
  severity: string;
  pattern: string | null;
  messages: ThemeMessage[];
};

function patternStillFits(pattern: string, quotes: string[]) {
  const words = pattern.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
  if (words.length === 0) return false;
  const blob = quotes.join(" ").toLowerCase();
  return words.every((word) => blob.includes(word));
}

function mostCommonSeverity(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((left, right) => {
    if (right[1] !== left[1]) return right[1] - left[1];
    return SEVERITY_ORDER.indexOf(left[0]) - SEVERITY_ORDER.indexOf(right[0]);
  })[0]?.[0] ?? "low";
}

async function patternForQuotes(theme: string, quotes: string[]) {
  if (quotes.length < 2) return null;
  const key = process.env.NVIDIA_API_KEY;
  if (!key) return null;

  const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      model: STORY_MODEL,
      temperature: 0,
      max_tokens: 80,
      chat_template_kwargs: { enable_thinking: false },
      messages: [
        {
          role: "user",
          content: `Theme: ${theme}
Quotes:
${quotes.map((quote) => `- ${quote}`).join("\n")}

Reply with one short pattern that is repeated in these quotes. Use only words supported by the quotes. If they do not share a pattern, reply with exactly: none`,
        },
      ],
    }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = body.choices?.[0]?.message?.content?.trim().replace(/\s+/g, " ") ?? "";
  if (!text || text.toLowerCase() === "none" || text.length > 240) return null;
  return text.replace(/^pattern:\s*/i, "");
}

export async function getThemeDetail(theme: string): Promise<ThemeDetail | null> {
  const supabase = getServiceClient();
  if (!supabase) return null;

  const [tagged, feedback, themeRow] = await Promise.all([
    supabase
      .from("fb_tags")
      .select("feedback_id,severity,quote")
      .eq("theme", theme)
      .eq("quote_verified", true)
      .limit(1000),
    supabase.from("fb_feedback").select("id,date,source,user_type").limit(1000),
    supabase.from("fb_themes").select("description").eq("name", theme).maybeSingle(),
  ]);
  if (tagged.error || feedback.error || !tagged.data?.length || !feedback.data) {
    return null;
  }

  const numbers = messageNumbers(
    feedback.data.map((row) => ({ id: row.id, date: row.date })),
  );
  const byId = new Map(feedback.data.map((row) => [row.id, row]));
  const messages = tagged.data
    .flatMap((tag) => {
      const row = byId.get(tag.feedback_id);
      if (!row || !tag.quote?.trim()) return [];
      return [
        {
          id: row.id,
          number: numbers.get(row.id) ?? 0,
          quote: tag.quote.trim(),
          date: row.date,
          source: row.source,
          userType: row.user_type,
          severity: tag.severity,
        },
      ];
    })
    .sort((left, right) => left.number - right.number);

  if (messages.length === 0) return null;

  const quotes = messages.map((message) => message.quote);
  const stored = themeRow.data?.description ?? "";
  let pattern = stored && stored !== "none" && patternStillFits(stored, quotes) ? stored : null;
  if (!pattern && !stored) {
    try {
      pattern = await patternForQuotes(theme, quotes);
    } catch {
      pattern = null;
    }
  }
  if (!pattern && stored && stored !== "none" && !patternStillFits(stored, quotes)) {
    pattern = sharedPattern(quotes);
    const nextValue = pattern ?? "none";
    if (stored !== nextValue) {
      await supabase.from("fb_themes").update({ description: nextValue }).eq("name", theme);
    }
  } else if (!stored) {
    pattern = pattern ?? sharedPattern(quotes);
    const nextValue = pattern ?? "none";
    await supabase.from("fb_themes").update({ description: nextValue }).eq("name", theme);
  }

  return {
    theme,
    shown: messages.length,
    total: feedback.data.length,
    severity: mostCommonSeverity(messages.map((message) => message.severity)),
    pattern,
    messages,
  };
}

async function storyDraftFor(detail: ThemeDetail) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new Error("Add NVIDIA_API_KEY to feedback-board/.env.local and restart the site.");

  const allowed = detail.messages.map((message) => message.number);
  const quotes = detail.messages
    .map((message) => `#${message.number}: "${message.quote}"`)
    .join("\n");
  let lastError = "Story request failed.";

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          model: STORY_MODEL,
          temperature: 0,
          max_tokens: 900,
          chat_template_kwargs: { enable_thinking: false },
          messages: [
            {
              role: "user",
              content: `Write a product story from these quotes only. Do not add a device, cause, or result that no quote states.
If the quotes describe different problems, say so in the finding. Write a criterion only for a problem the cited quotes actually describe.

Theme: ${detail.theme}
Quotes:
${quotes}

Return JSON only:
{"title":"","finding":"","story":"","criteria":["",""]}
title is a short headline for the failure.
finding says what the quotes show and cites quote numbers in parentheses, such as (26, 32).
story is one sentence: As a <person>, I want <change>, so that <result>.
criteria has 2 to 4 checks a builder can verify. Each one cites its quote numbers in parentheses.
Every cited number must be one of: ${allowed.join(", ")}.`,
            },
          ],
        }),
      });
      const body = (await response.json()) as {
        error?: { message?: string };
        choices?: { message?: { content?: unknown } }[];
      };
      if (!response.ok) {
        lastError = body.error?.message || `Story request failed (${response.status}).`;
        if (response.status === 401 || response.status === 403) break;
      } else {
        const content = body.choices?.[0]?.message?.content;
        const text = typeof content === "string" ? content : "";
        if (!text) {
          lastError = "Story response was empty.";
        } else {
          const fenced = text.trim().match(/```(?:json)?\s*([\s\S]*?)```/);
          const raw = (fenced?.[1] ?? text).trim();
          const start = raw.indexOf("{");
          const end = raw.lastIndexOf("}");
          const parsed = JSON.parse(
            start >= 0 && end > start ? raw.slice(start, end + 1) : raw,
          ) as unknown;
          const draft = parseStoryDraft(parsed, allowed);
          if (draft) return draft;
          lastError = "Story cited a message that is not in this issue, so it was discarded.";
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Story request failed.";
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
  }
  throw new Error(lastError);
}

export async function writeStoryFile(detail: ThemeDetail) {
  const draft = await storyDraftFor(detail);
  const markdown = storyMarkdown({
    shown: detail.shown,
    total: detail.total,
    numbers: detail.messages.map((message) => message.number),
    draft,
    confidence: storyConfidence(detail.messages),
  });
  const directory = path.join(process.cwd(), "stories");
  await mkdir(directory, { recursive: true });
  const filename = `${storySlug(detail.theme)}.md`;
  await writeFile(path.join(directory, filename), markdown, "utf8");
  return { markdown, filename };
}

export function detailSummary(detail: ThemeDetail) {
  const userLabel = detail.shown === 1 ? "user" : "users";
  return `${detail.shown} of ${detail.total} messages · ${detail.shown} ${userLabel} · ${severityLabel(detail.severity)} severity`;
}

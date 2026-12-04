import "server-only";
import { getServiceClient } from "@/lib/supabase-admin";
import {
  parseTagPayload,
  type TagDraft,
  type TagRejection,
  type TagRunResult,
} from "@/lib/tag-result";
import { selectBoard } from "@/lib/board";
import type { BoardFilters } from "@/lib/board";
import { groupThemes, trendFor, type ThemeGroup } from "@/lib/group-themes";
import { tagPrompt } from "@/lib/tag-prompt";

const TAGS_TABLE = "fb_tags";
const THEMES_TABLE = "fb_themes";
const BATCH_SIZE = 8;
const MAX_PER_RUN = 40;
const MODEL =
  process.env.NVIDIA_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b";
const MISSING_KEY =
  "Add NVIDIA_API_KEY to feedback-board/.env.local. Get a free key at build.nvidia.com/settings, then restart the site.";

export type StoredTag = {
  id: string;
  theme: string;
  severity: string;
  sentiment: string;
  quote: string;
  quoteVerified: boolean;
};

type ReviewRow = { id: string; text: string };

const tagJsonSchema = {
  name: "review_tags",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["tags"],
    properties: {
      tags: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "theme", "severity", "sentiment", "quote"],
          properties: {
            id: { type: "string" },
            theme: { type: "string" },
            severity: { type: "string", enum: ["high", "medium", "low"] },
            sentiment: {
              type: "string",
              enum: ["negative", "neutral", "positive"],
            },
            quote: { type: "string" },
          },
        },
      },
    },
  },
} as const;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messageText(content: unknown) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

function parseModelJson(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced?.[1] ?? trimmed).trim();
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1)) as unknown;
    }
    throw new Error("Model did not return JSON.");
  }
}

async function callModel(reviews: ReviewRow[]) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new Error(MISSING_KEY);

  let lastError = "Model request failed.";
  let useSchema = true;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(
        "https://integrate.api.nvidia.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            model: MODEL,
            temperature: 0,
            max_tokens: 2500,
            chat_template_kwargs: { enable_thinking: false },
            messages: [
              {
                role: "system",
                content:
                  "You tag customer reviews and reply only with the requested JSON.",
              },
              { role: "user", content: tagPrompt(reviews) },
            ],
            ...(useSchema
              ? {
                  response_format: {
                    type: "json_schema",
                    json_schema: tagJsonSchema,
                  },
                }
              : {}),
          }),
        },
      );
      const body = (await response.json()) as {
        error?: { message?: string };
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        choices?: { message?: { content?: unknown } }[];
      };
      if (!response.ok) {
        lastError = body.error?.message || `Model request failed (${response.status}).`;
        if (response.status === 401 || response.status === 403) break;
        if (response.status === 400 && useSchema) {
          useSchema = false;
          continue;
        }
        if (response.status === 429) {
          await sleep(attempt * 2000);
          continue;
        }
      } else {
        const content = messageText(body.choices?.[0]?.message?.content);
        if (!content) {
          lastError = "Model returned an empty response.";
        } else {
          return {
            payload: parseModelJson(content),
            promptTokens: body.usage?.prompt_tokens ?? 0,
            completionTokens: body.usage?.completion_tokens ?? 0,
          };
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Model request failed.";
    }
    await sleep(attempt * 1000);
  }
  throw new Error(lastError);
}

async function saveTags(tags: TagDraft[]) {
  const supabase = getServiceClient();
  if (!supabase) {
    return "Supabase is not configured.";
  }
  if (tags.length === 0) return null;

  const themes = [...new Set(tags.map((tag) => tag.theme))].map((name) => ({
    name,
  }));
  const themeWrite = await supabase.from(THEMES_TABLE).upsert(themes, {
    onConflict: "name",
    ignoreDuplicates: true,
  });
  if (themeWrite.error) {
    return `Could not save themes: ${themeWrite.error.message}`;
  }

  const ids = [...new Set(tags.map((tag) => tag.id))];
  const removed = await supabase.from(TAGS_TABLE).delete().in("feedback_id", ids);
  if (removed.error) {
    return `Could not replace old tags: ${removed.error.message}`;
  }

  const inserted = await supabase.from(TAGS_TABLE).insert(
    tags.map((tag) => ({
      feedback_id: tag.id,
      theme: tag.theme,
      severity: tag.severity,
      sentiment: tag.sentiment,
      quote: tag.quote,
      quote_verified: tag.quoteVerified,
    })),
  );
  if (inserted.error) {
    return `Could not save tags: ${inserted.error.message}. If this says permission denied, run: grant all on table public.fb_tags to service_role; grant all on table public.fb_themes to service_role;`;
  }
  return null;
}

export async function listThemeGroups(filters: BoardFilters): Promise<
  | {
      ok: true;
      issues: ThemeGroup[];
      working: ThemeGroup[];
      sentiment: { negative: number; neutral: number; positive: number };
      messageCount: number;
      range: { start: string; end: string };
      isThisWeek: boolean;
      earliest: string;
      newest: string;
      sources: string[];
      userTypes: string[];
      unsetUserType: boolean;
    }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const [tagged, feedback] = await Promise.all([
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id,theme,severity,sentiment,quote")
      .eq("quote_verified", true)
      .limit(1000),
    supabase.from("fb_feedback").select("id,date,source,user_type").limit(1000),
  ]);
  if (tagged.error) return { ok: false, error: tagged.error.message };
  if (feedback.error) return { ok: false, error: feedback.error.message };

  const messages = ((feedback.data ?? []) as {
    id: string;
    date: string;
    source: string;
    user_type: string | null;
  }[]).map((row) => ({
    id: row.id,
    date: row.date,
    source: row.source,
    userType: row.user_type,
  }));
  const tags = ((tagged.data ?? []) as {
    feedback_id: string;
    theme: string;
    severity: string;
    sentiment: string;
    quote: string;
  }[]).map((row) => ({
    id: row.feedback_id,
    theme: row.theme,
    severity: row.severity,
    sentiment: row.sentiment,
    quote: row.quote,
  }));
  const selected = selectBoard(messages, tags, filters);
  const grouped = groupThemes(selected.rows, selected.previousCounts);
  if (selected.currentTrendCounts) {
    for (const group of [...grouped.issues, ...grouped.working]) {
      group.trend = trendFor(
        selected.currentTrendCounts.get(group.theme) ?? 0,
        selected.previousCounts.get(group.theme) ?? 0,
      );
    }
  }

  return {
    ok: true,
    ...grouped,
    sentiment: selected.sentiment,
    messageCount: selected.messageCount,
    range: selected.windows.selected,
    isThisWeek: selected.windows.isThisWeek,
    earliest: messages.map((message) => message.date).filter(Boolean).sort()[0] ?? "",
    newest: messages.map((message) => message.date).filter(Boolean).sort().at(-1) ?? "",
    sources: [...new Set(messages.map((message) => message.source).filter(Boolean))].sort(),
    userTypes: [...new Set(messages.flatMap((message) => (message.userType ? [message.userType] : [])))].sort(),
    unsetUserType: messages.some((message) => !message.userType),
  };
}

export async function listStoredTags(): Promise<
  | { ok: true; rows: StoredTag[]; verified: number; unverified: number }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const [recent, verifiedCount, unverifiedCount] = await Promise.all([
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id,theme,severity,sentiment,quote,quote_verified")
      .order("feedback_id", { ascending: true })
      .limit(50),
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id", { count: "exact", head: true })
      .eq("quote_verified", true),
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id", { count: "exact", head: true })
      .eq("quote_verified", false),
  ]);

  if (recent.error) return { ok: false, error: recent.error.message };
  if (verifiedCount.error) return { ok: false, error: verifiedCount.error.message };
  if (unverifiedCount.error) {
    return { ok: false, error: unverifiedCount.error.message };
  }

  const rows = ((recent.data ?? []) as {
    feedback_id: string;
    theme: string;
    severity: string;
    sentiment: string;
    quote: string;
    quote_verified: boolean;
  }[]).map((row) => ({
    id: row.feedback_id,
    theme: row.theme,
    severity: row.severity,
    sentiment: row.sentiment,
    quote: row.quote,
    quoteVerified: row.quote_verified,
  }));

  return {
    ok: true,
    rows,
    verified: verifiedCount.count ?? 0,
    unverified: unverifiedCount.count ?? 0,
  };
}

async function reviewsNeedingTags(): Promise<
  | { ok: true; rows: ReviewRow[]; remainingAfterCap: number }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const [feedback, verified] = await Promise.all([
    supabase.from("fb_feedback").select("id,text"),
    supabase.from(TAGS_TABLE).select("feedback_id").eq("quote_verified", true),
  ]);
  if (feedback.error) return { ok: false, error: feedback.error.message };
  if (verified.error) return { ok: false, error: verified.error.message };

  const done = new Set(
    ((verified.data ?? []) as { feedback_id: string }[]).map((row) => row.feedback_id),
  );
  const pending = ((feedback.data ?? []) as ReviewRow[]).filter((row) => !done.has(row.id));
  return {
    ok: true,
    rows: pending.slice(0, MAX_PER_RUN),
    remainingAfterCap: Math.max(0, pending.length - MAX_PER_RUN),
  };
}

async function tagReviews(
  pending: { rows: ReviewRow[]; remainingAfterCap: number },
): Promise<TagRunResult> {
  const empty: TagRunResult = {
    error: null,
    tagged: 0,
    verified: 0,
    unverified: 0,
    rejected: [],
    promptTokens: 0,
    completionTokens: 0,
    estimatedUsd: 0,
    remaining: pending.remainingAfterCap,
  };

  if (!process.env.NVIDIA_API_KEY) {
    return { ...empty, error: MISSING_KEY };
  }
  if (pending.rows.length === 0) return empty;

  const rejected: TagRejection[] = [];
  const saved: TagDraft[] = [];
  let promptTokens = 0;
  let completionTokens = 0;

  for (let index = 0; index < pending.rows.length; index += BATCH_SIZE) {
    const batch = pending.rows.slice(index, index + BATCH_SIZE);
    const messages = new Map(batch.map((row) => [row.id, row.text]));
    try {
      const model = await callModel(batch);
      promptTokens += model.promptTokens;
      completionTokens += model.completionTokens;
      const parsed = parseTagPayload(model.payload, messages);
      rejected.push(...parsed.rejected);
      const writeError = await saveTags(parsed.tags);
      if (writeError) return { ...empty, error: writeError, rejected };
      saved.push(...parsed.tags);
      console.info(
        JSON.stringify({
          event: "tag_batch",
          model: MODEL,
          reviews: batch.length,
          promptTokens: model.promptTokens,
          completionTokens: model.completionTokens,
          estimatedUsd: 0,
        }),
      );
    } catch (error) {
      return {
        ...empty,
        error: error instanceof Error ? error.message : "Tagging failed.",
        tagged: saved.length,
        verified: saved.filter((tag) => tag.quoteVerified).length,
        unverified: saved.filter((tag) => !tag.quoteVerified).length,
        rejected,
        promptTokens,
        completionTokens,
        estimatedUsd: 0,
        remaining: pending.rows.length - index + pending.remainingAfterCap,
      };
    }
  }

  return {
    error: null,
    tagged: saved.length,
    verified: saved.filter((tag) => tag.quoteVerified).length,
    unverified: saved.filter((tag) => !tag.quoteVerified).length,
    rejected,
    promptTokens,
    completionTokens,
    estimatedUsd: 0,
    remaining: pending.remainingAfterCap,
  };
}

async function reviewsTaggedUnclear(): Promise<
  | { ok: true; rows: ReviewRow[] }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const tagged = await supabase
    .from(TAGS_TABLE)
    .select("feedback_id")
    .eq("theme", "unclear")
    .limit(1000);
  if (tagged.error) return { ok: false, error: tagged.error.message };

  const ids = [
    ...new Set(
      ((tagged.data ?? []) as { feedback_id: string }[]).map((row) => row.feedback_id),
    ),
  ];
  if (ids.length === 0) return { ok: true, rows: [] };

  const feedback = await supabase.from("fb_feedback").select("id,text").in("id", ids);
  if (feedback.error) return { ok: false, error: feedback.error.message };
  return { ok: true, rows: (feedback.data ?? []) as ReviewRow[] };
}

export async function retagUnclearFeedback(): Promise<TagRunResult> {
  const pending = await reviewsTaggedUnclear();
  if (!pending.ok) {
    return {
      error: pending.error,
      tagged: 0,
      verified: 0,
      unverified: 0,
      rejected: [],
      promptTokens: 0,
      completionTokens: 0,
      estimatedUsd: 0,
      remaining: 0,
    };
  }
  return tagReviews({ rows: pending.rows.slice(0, MAX_PER_RUN), remainingAfterCap: 0 });
}

export async function tagStoredFeedback(): Promise<TagRunResult> {
  const empty: TagRunResult = {
    error: null,
    tagged: 0,
    verified: 0,
    unverified: 0,
    rejected: [],
    promptTokens: 0,
    completionTokens: 0,
    estimatedUsd: 0,
    remaining: 0,
  };

  const pending = await reviewsNeedingTags();
  if (!pending.ok) return { ...empty, error: pending.error };
  return tagReviews(pending);
}
